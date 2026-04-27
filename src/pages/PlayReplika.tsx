import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ArrowLeft, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound";
import { MItem, MC } from "@/lib/mcAssets";

interface ReplikaState {
  round: number;
  phase: "show" | "build" | "reveal" | "done";
  pattern: number[];
  timeLimit: number;
  showStartedAt?: string;
  buildStartedAt?: string;
  submissions: Record<string, number[]>;
  scores: Record<string, number>;
  winner?: string;
}

interface GameStateRow {
  id: string;
  lobby_id: string;
  game: string;
  status: string;
  state: ReplikaState;
  current_turn: string | null;
  winner_id: string | null;
  updated_at: string;
}

interface LobbyRow {
  id: string;
  host_id: string;
  stake: number;
  status: string;
}

interface PlayerRow {
  user_id: string;
  slot: number;
}

interface ProfileRow {
  id: string;
  username: string;
  minecraft_ign: string;
}

const SHOW_PER_BLOCK_MS = 700; // each block reveals one after another
const SHOW_HOLD_MS = 1500; // after last block, hold the full pattern briefly
const ROUNDS_TOTAL = 5;
const PLATFORM_FEE = 0.05;

function makePattern(n: number): number[] {
  const cells = Array.from({ length: 25 }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < n && cells.length > 0; i++) {
    const idx = Math.floor(Math.random() * cells.length);
    out.push(cells.splice(idx, 1)[0]);
  }
  return out.sort((a, b) => a - b);
}

export default function PlayReplika() {
  const { lobbyId } = useParams<{ lobbyId: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [lobby, setLobby] = useState<LobbyRow | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({});
  const [gs, setGs] = useState<GameStateRow | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [now, setNow] = useState(Date.now());
  const tickRef = useRef<number | null>(null);
  const advancedRef = useRef<string>(""); // guard against double advance

  // Tick clock
  useEffect(() => {
    tickRef.current = window.setInterval(() => setNow(Date.now()), 200);
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, []);

  const loadAll = async () => {
    if (!lobbyId) return;
    const [{ data: l }, { data: ps }, { data: state }] = await Promise.all([
      supabase.from("game_lobbies").select("*").eq("id", lobbyId).maybeSingle(),
      supabase.from("lobby_players").select("user_id,slot").eq("lobby_id", lobbyId),
      supabase.from("game_states").select("*").eq("lobby_id", lobbyId).maybeSingle(),
    ]);
    setLobby((l ?? null) as LobbyRow | null);
    setPlayers((ps ?? []) as PlayerRow[]);
    setGs((state ?? null) as unknown as GameStateRow | null);

    const ids = (ps ?? []).map((p: PlayerRow) => p.user_id);
    if (ids.length) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id,username,minecraft_ign")
        .in("id", ids);
      const map: Record<string, ProfileRow> = {};
      (profs ?? []).forEach((p: ProfileRow) => (map[p.id] = p));
      setProfiles(map);
    }
  };

  useEffect(() => {
    if (!lobbyId) return;
    void loadAll();
    const ch = supabase
      .channel(`replika-${lobbyId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_states", filter: `lobby_id=eq.${lobbyId}` }, () =>
        void loadAll(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "game_lobbies", filter: `id=eq.${lobbyId}` }, () =>
        void loadAll(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobbyId]);

  // Reset selection when round/phase changes
  useEffect(() => {
    setSelected(new Set());
    setSubmitted(false);
  }, [gs?.state.round, gs?.state.phase]);

  // Phase machine: show → build → reveal → next round
  useEffect(() => {
    if (!gs || !user || !lobby) return;
    if (gs.status !== "active") return;

    const st = gs.state;

    // Whichever connected player has the lowest user_id drives the state machine.
    // This way the game still advances even if the host disconnected.
    const driverId = [...players.map((p) => p.user_id)].sort()[0];
    if (driverId !== user.id) return;


    const guardKey = `${gs.id}-${st.round}-${st.phase}`;
    if (advancedRef.current === guardKey) return;

    // SHOW → BUILD after SHOW_DURATION_MS
    if (st.phase === "show") {
      const start = st.showStartedAt ? new Date(st.showStartedAt).getTime() : null;
      if (!start) {
        // Set start time
        advancedRef.current = guardKey;
        void supabase
          .from("game_states")
          .update({ state: { ...st, showStartedAt: new Date().toISOString() } })
          .eq("id", gs.id);
        return;
      }
      const totalShowMs = st.pattern.length * SHOW_PER_BLOCK_MS + SHOW_HOLD_MS;
      if (now - start >= totalShowMs) {
        advancedRef.current = guardKey;
        void supabase
          .from("game_states")
          .update({
            state: {
              ...st,
              phase: "build",
              buildStartedAt: new Date().toISOString(),
            },
          })
          .eq("id", gs.id);
      }
    }

    // BUILD → REVEAL when both submitted or timeout
    if (st.phase === "build") {
      const start = st.buildStartedAt ? new Date(st.buildStartedAt).getTime() : null;
      const elapsed = start ? (now - start) / 1000 : 0;
      const allSubmitted =
        players.length > 0 && players.every((p) => st.submissions[p.user_id] !== undefined);
      if (allSubmitted || (start && elapsed >= st.timeLimit)) {
        advancedRef.current = guardKey;
        // Score: +1 per correct submission
        const correctSet = new Set(st.pattern);
        const newScores = { ...st.scores };
        for (const p of players) {
          const sub = st.submissions[p.user_id];
          if (!sub) continue;
          const subSet = new Set(sub);
          const exact =
            subSet.size === correctSet.size &&
            [...subSet].every((v) => correctSet.has(v));
          if (exact) newScores[p.user_id] = (newScores[p.user_id] ?? 0) + 1;
        }
        void supabase
          .from("game_states")
          .update({
            state: { ...st, phase: "reveal", scores: newScores },
          })
          .eq("id", gs.id);
      }
    }

    // REVEAL → next round after 4s
    if (st.phase === "reveal") {
      // Use a short setTimeout once
      const t = window.setTimeout(() => {
        advancedRef.current = guardKey;
        if (st.round >= ROUNDS_TOTAL) {
          // Game done — pick winner = highest score
          const entries = Object.entries(st.scores);
          entries.sort((a, b) => b[1] - a[1]);
          const winner = entries[0]?.[0] ?? null;
          void supabase
            .from("game_states")
            .update({
              state: { ...st, phase: "done", winner: winner ?? undefined },
              status: "completed",
              winner_id: winner,
            })
            .eq("id", gs.id);
          void supabase
            .from("game_lobbies")
            .update({ status: "completed", winner_id: winner })
            .eq("id", lobby.id);
        } else {
          // Next round — increase difficulty
          const nextRound = st.round + 1;
          const nextSize = Math.min(8, 4 + nextRound - 1); // 4,5,6,7,8
          const nextTime = Math.max(15, 30 - (nextRound - 1) * 3);
          void supabase
            .from("game_states")
            .update({
              state: {
                ...st,
                round: nextRound,
                phase: "show",
                pattern: makePattern(nextSize),
                timeLimit: nextTime,
                submissions: {},
                showStartedAt: undefined,
                buildStartedAt: undefined,
              },
            })
            .eq("id", gs.id);
        }
      }, 3500);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gs?.state.phase, gs?.state.round, now, players.length, players.map((p) => p.user_id).join(",")]);


  // Win → coin payout (driver triggers once)
  useEffect(() => {
    if (!gs || !lobby || !user || gs.state.phase !== "done") return;
    const driverId = [...players.map((p) => p.user_id)].sort()[0];
    if (driverId !== user.id) return;
    const payoutKey = `payout-${gs.id}`;
    if (advancedRef.current === payoutKey) return;
    advancedRef.current = payoutKey;

    const winner = gs.state.winner;
    if (!winner) return;
    const totalPot = lobby.stake * players.length;
    const fee = Math.floor(totalPot * PLATFORM_FEE);
    const prize = totalPot - fee;

    void (async () => {
      // Record win for leaderboard
      await supabase.from("game_wins").insert({
        user_id: winner,
        game: "replika",
        fee,
      });
      // Atomic stake transfer + 5% fee + wins/losses increment
      const loser = players.find((p) => p.user_id !== winner)?.user_id;
      if (loser) {
        const { error } = await (supabase.rpc as any)("settle_match", {
          p_match_id: gs.id,
          p_winner: winner,
          p_loser: loser,
          p_stake: lobby.stake,
        });
        if (error) console.error("settle_match replika", error);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gs?.state.phase, gs?.state.winner]);

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6">
        <div>
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🔑 NICHT EINGELOGGT</h1>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">
            ← STARTSEITE
          </Link>
        </div>
      </div>
    );
  }

  if (!lobby || !gs) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-white/60" />
      </div>
    );
  }

  const st = gs.state;
  const me = players.find((p) => p.user_id === user.id);
  const opp = players.find((p) => p.user_id !== user.id);
  const meProf = me ? profiles[me.user_id] : null;
  const oppProf = opp ? profiles[opp.user_id] : null;

  const toggleCell = (idx: number) => {
    if (st.phase !== "build" || submitted) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else if (next.size < st.pattern.length) next.add(idx);
      return next;
    });
    playSound("click");
  };

  const submit = async () => {
    if (st.phase !== "build" || submitted || !user) return;
    if (selected.size === 0) {
      toast.error("Wähle erst ein paar Felder!");
      return;
    }
    setSubmitted(true);
    const arr = Array.from(selected).sort((a, b) => a - b);
    const newSubs = { ...st.submissions, [user.id]: arr };
    await supabase
      .from("game_states")
      .update({ state: { ...st, submissions: newSubs } })
      .eq("id", gs.id);
    playSound("open");
    toast.success("Eingereicht — warte auf Gegner.");
  };

  const totalShowMs = st.pattern.length * SHOW_PER_BLOCK_MS + SHOW_HOLD_MS;
  const showElapsed = st.showStartedAt ? now - new Date(st.showStartedAt).getTime() : 0;
  const showRemaining = Math.max(0, totalShowMs - showElapsed);
  // How many pattern blocks have been revealed so far (sequentially).
  const revealedCount = st.showStartedAt
    ? Math.min(st.pattern.length, Math.floor(showElapsed / SHOW_PER_BLOCK_MS) + 1)
    : 0;
  const buildRemaining = st.buildStartedAt
    ? Math.max(0, st.timeLimit * 1000 - (now - new Date(st.buildStartedAt).getTime()))
    : st.timeLimit * 1000;

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-3xl">
      <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Lobby verlassen
      </Link>

      {/* Header: VS + scores */}
      <div className="glass-strong rounded-2xl p-5 mb-6 flex items-center justify-between">
        <PlayerBadge profile={meProf} score={st.scores[user.id] ?? 0} you />
        <div className="text-center">
          <p className="font-pixel text-[9px] text-white/55 mb-1">RUNDE</p>
          <p
            className="font-pixel text-xl"
            style={{ color: "hsl(var(--game-pink))", textShadow: "0 0 14px hsl(var(--game-pink))" }}
          >
            {Math.min(st.round, ROUNDS_TOTAL)} / {ROUNDS_TOTAL}
          </p>
          <p className="font-pixel text-[9px] text-white/55 mt-1">
            POT: ${(lobby.stake * players.length).toFixed(2)}
          </p>
        </div>
        <PlayerBadge profile={oppProf} score={opp ? st.scores[opp.user_id] ?? 0 : 0} />
      </div>

      {/* Phase banner */}
      <PhaseBanner
        phase={st.phase}
        showMs={showRemaining}
        buildMs={buildRemaining}
        timeLimit={st.timeLimit}
        revealedCount={revealedCount}
        totalBlocks={st.pattern.length}
      />

      {/* Grid */}
      <div className="glass-strong rounded-2xl p-6 mb-4">
        <Grid
          phase={st.phase}
          pattern={st.pattern}
          revealedCount={revealedCount}
          selected={selected}
          mySubmission={st.submissions[user.id]}
          onToggle={toggleCell}
        />
      </div>

      {/* Action */}
      {st.phase === "build" && !submitted && (
        <button
          onClick={submit}
          className="w-full font-pixel text-[11px] px-5 py-4 rounded-xl bg-white text-black hover:bg-white/90 transition shadow-[0_0_28px_rgba(255,255,255,0.35)]"
        >
          ✓ EINREICHEN ({selected.size} / {st.pattern.length})
        </button>
      )}
      {st.phase === "build" && submitted && (
        <div
          className="rounded-xl p-4 text-center"
          style={{ background: "hsl(var(--game-cyan) / 0.1)", border: "1px solid hsl(var(--game-cyan) / 0.4)" }}
        >
          <p className="font-pixel text-[10px] text-game-cyan animate-pulse">
            ⏳ WARTE AUF GEGNER…
          </p>
        </div>
      )}

      {/* Done overlay */}
      {st.phase === "done" && (
        <DoneScreen
          winnerId={st.winner ?? null}
          isMe={st.winner === user.id}
          winnerProfile={st.winner ? profiles[st.winner] : null}
          stake={lobby.stake * players.length}
          onLeave={() => navigate("/")}
        />
      )}
    </div>
  );
}

const PlayerBadge = ({
  profile,
  score,
  you,
}: {
  profile: ProfileRow | null;
  score: number;
  you?: boolean;
}) => (
  <div className="flex items-center gap-3">
    <div className="text-right">
      <p className="font-pixel text-[9px] text-white/55">{you ? "DU" : "GEGNER"}</p>
      <p className="font-pixel text-sm text-white">{profile?.username ?? "—"}</p>
      <p
        className="font-pixel text-base"
        style={{ color: "hsl(var(--game-gold))", textShadow: "0 0 10px hsl(var(--game-gold))" }}
      >
        {score} ✓
      </p>
    </div>
    {profile ? (
      <img
        src={`https://mc-heads.net/avatar/${profile.minecraft_ign}/64`}
        alt=""
        className="h-14 w-14 rounded-lg"
        style={{
          imageRendering: "pixelated",
          boxShadow: you ? "0 0 20px hsl(var(--game-cyan) / 0.5)" : "0 0 20px hsl(var(--game-pink) / 0.4)",
        }}
      />
    ) : (
      <div className="h-14 w-14 rounded-lg bg-white/5" />
    )}
  </div>
);

const PhaseBanner = ({
  phase,
  showMs,
  buildMs,
  timeLimit,
  revealedCount,
  totalBlocks,
}: {
  phase: ReplikaState["phase"];
  showMs: number;
  buildMs: number;
  timeLimit: number;
  revealedCount?: number;
  totalBlocks?: number;
}) => {
  if (phase === "show") {
    return (
      <div
        className="rounded-xl p-3 mb-4 text-center"
        style={{ background: "hsl(var(--game-pink) / 0.12)", border: "1px solid hsl(var(--game-pink) / 0.5)" }}
      >
        <p className="font-pixel text-[10px]" style={{ color: "hsl(var(--game-pink))" }}>
          👁 MERK DIR DAS MUSTER · {revealedCount ?? 0}/{totalBlocks ?? 0} · {(showMs / 1000).toFixed(1)}s
        </p>
      </div>
    );
  }
  if (phase === "build") {
    const pct = (buildMs / 1000 / timeLimit) * 100;
    const sec = Math.ceil(buildMs / 1000);
    const danger = sec <= 5;
    return (
      <div className="mb-4">
        <p
          className="font-pixel text-[10px] text-center mb-2"
          style={{ color: danger ? "hsl(var(--game-red))" : "hsl(var(--game-cyan))" }}
        >
          🛠 BAUE DAS MUSTER NACH · {sec}s
        </p>
        <div className="h-2 rounded-full overflow-hidden bg-white/10">
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${pct}%`,
              background: danger ? "hsl(var(--game-red))" : "hsl(var(--game-cyan))",
              boxShadow: danger ? "0 0 12px hsl(var(--game-red))" : "0 0 12px hsl(var(--game-cyan))",
            }}
          />
        </div>
      </div>
    );
  }
  if (phase === "reveal") {
    return (
      <div
        className="rounded-xl p-3 mb-4 text-center animate-fade-up"
        style={{ background: "hsl(var(--game-gold) / 0.12)", border: "1px solid hsl(var(--game-gold) / 0.5)" }}
      >
        <p className="font-pixel text-[10px]" style={{ color: "hsl(var(--game-gold))" }}>
          ✨ AUFLÖSUNG
        </p>
      </div>
    );
  }
  return null;
};

const Grid = ({
  phase,
  pattern,
  revealedCount = 0,
  selected,
  mySubmission,
  onToggle,
}: {
  phase: ReplikaState["phase"];
  pattern: number[];
  revealedCount?: number;
  selected: Set<number>;
  mySubmission?: number[];
  onToggle: (idx: number) => void;
}) => {
  // Sequential reveal: only the first `revealedCount` blocks of the pattern
  // are visible during the SHOW phase. During REVEAL, the whole pattern is shown.
  const visiblePattern = phase === "show" ? pattern.slice(0, revealedCount) : pattern;
  const patternSet = new Set(visiblePattern);
  const fullPatternSet = new Set(pattern);
  const subSet = new Set(mySubmission ?? []);

  return (
    <div className="grid grid-cols-5 gap-2 max-w-md mx-auto">
      {Array.from({ length: 25 }).map((_, idx) => {
        const isPattern = patternSet.has(idx);
        const isInFullPattern = fullPatternSet.has(idx);
        const isSelected = selected.has(idx);
        const isSubmitted = subSet.has(idx);

        let bg = "rgba(255,255,255,0.04)";
        let border = "1px solid rgba(255,255,255,0.08)";
        let glow = "";
        let content: React.ReactNode = null;

        if (phase === "show" && isPattern) {
          bg = "hsl(var(--game-pink) / 0.25)";
          border = "1px solid hsl(var(--game-pink) / 0.7)";
          glow = "0 0 14px hsl(var(--game-pink))";
          content = <MItem src={MC.diamondBlock} size={32} />;
        } else if (phase === "build" && isSelected) {
          bg = "hsl(var(--game-cyan) / 0.25)";
          border = "1px solid hsl(var(--game-cyan) / 0.7)";
          glow = "0 0 14px hsl(var(--game-cyan))";
          content = <MItem src={MC.diamondBlock} size={32} />;
        } else if (phase === "reveal") {
          if (isPattern && isSubmitted) {
            bg = "hsl(var(--game-green) / 0.25)";
            border = "1px solid hsl(var(--game-green) / 0.7)";
            glow = "0 0 14px hsl(var(--game-green))";
            content = <MItem src={MC.diamondBlock} size={32} />;
          } else if (isPattern && !isSubmitted) {
            bg = "hsl(var(--game-pink) / 0.18)";
            border = "1px dashed hsl(var(--game-pink) / 0.6)";
            content = <MItem src={MC.diamondBlock} size={28} />;
          } else if (!isPattern && isSubmitted) {
            bg = "hsl(var(--game-red) / 0.2)";
            border = "1px solid hsl(var(--game-red) / 0.6)";
            content = <span className="text-game-red font-pixel text-sm">✗</span>;
          }
        }

        return (
          <button
            key={idx}
            onClick={() => onToggle(idx)}
            disabled={phase !== "build"}
            className="aspect-square rounded-lg flex items-center justify-center transition-all"
            style={{ background: bg, border, boxShadow: glow }}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
};

const DoneScreen = ({
  winnerId,
  isMe,
  winnerProfile,
  stake,
  onLeave,
}: {
  winnerId: string | null;
  isMe: boolean;
  winnerProfile: ProfileRow | null;
  stake: number;
  onLeave: () => void;
}) => {
  const prize = Math.floor(stake * (1 - PLATFORM_FEE));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 animate-modal-in" style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(16px)" }}>
      <div
        className="glass-strong rounded-2xl p-8 max-w-md w-full text-center"
        style={{
          boxShadow: isMe
            ? "0 0 60px hsl(var(--game-gold) / 0.55)"
            : "0 0 60px hsl(var(--game-red) / 0.4)",
        }}
      >
        {isMe ? (
          <>
            <Trophy
              className="h-20 w-20 mx-auto mb-4"
              style={{
                color: "hsl(var(--game-gold))",
                filter: "drop-shadow(0 0 30px hsl(var(--game-gold)))",
              }}
            />
            <h2 className="font-pixel text-2xl text-white text-glow mb-3">VICTORY!</h2>
            <p className="text-white/70 mb-2">Du hast gewonnen!</p>
            <p
              className="font-pixel text-xl"
              style={{ color: "hsl(var(--game-gold))", textShadow: "0 0 14px hsl(var(--game-gold))" }}
            >
              +${prize.toFixed(2)}
            </p>
            <p className="text-[10px] text-white/45 mt-1">(nach 5% Plattformgebühr)</p>
          </>
        ) : (
          <>
            <div className="text-6xl mb-4">😢</div>
            <h2 className="font-pixel text-xl text-white mb-3">VERLOREN</h2>
            {winnerProfile && (
              <div className="flex items-center justify-center gap-3 mb-3">
                <img
                  src={`https://mc-heads.net/avatar/${winnerProfile.minecraft_ign}/48`}
                  alt=""
                  className="h-10 w-10 rounded"
                  style={{ imageRendering: "pixelated" }}
                />
                <p className="text-white/80">{winnerProfile.username} gewinnt!</p>
              </div>
            )}
          </>
        )}
        <button
          onClick={onLeave}
          className="mt-6 font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black"
        >
          ← STARTSEITE
        </button>
      </div>
    </div>
  );
};
