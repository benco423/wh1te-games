import { useEffect, useState, useCallback, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ArrowLeft, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound";
import { MItem, MC } from "@/lib/mcAssets";
import { formatUsd, PLATFORM_FEE_PCT } from "@/lib/money";
import { VictoryScreen } from "@/components/games/VictoryScreen";

/* ─────────────────────────────────────────────────────────────────────
   Generic realtime game page.
   Handles: load lobby + players + profiles + game_state, sync via
   Supabase Realtime, and dispatch to per-game UI modules.
   On finish, calls settle_match RPC for stake payouts.
   ───────────────────────────────────────────────────────────────────── */

type GameKey = "connect4" | "memory" | "pixel" | "build" | "bomb";

interface LobbyRow {
  id: string;
  host_id: string;
  stake: number;
  status: string;
  game: string;
}
interface PlayerRow { user_id: string; slot: number; }
interface ProfileRow { id: string; username: string; minecraft_ign: string; }
interface GameStateRow {
  id: string;
  lobby_id: string;
  game: string;
  status: string;
  state: any;
  current_turn: string | null;
  winner_id: string | null;
  updated_at: string;
}

const GAME_TITLES: Record<GameKey, string> = {
  connect4: "Vier Gewinnt",
  memory: "Memory",
  pixel: "Pixel-Game",
  build: "Build-Game",
  bomb: "Bomben-Spiel",
};
const GAME_COLORS: Record<GameKey, string> = {
  connect4: "var(--game-gold)",
  memory: "var(--game-blue)",
  pixel: "var(--game-purple)",
  build: "var(--game-green)",
  bomb: "var(--game-red)",
};

export default function PlayGame() {
  const { game, lobbyId } = useParams<{ game: string; lobbyId: string }>();
  const gameKey = game as GameKey;
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [lobby, setLobby] = useState<LobbyRow | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({});
  const [gs, setGs] = useState<GameStateRow | null>(null);
  const [settled, setSettled] = useState(false);

  const color = `hsl(${GAME_COLORS[gameKey] ?? "var(--game-cyan)"})`;
  const title = GAME_TITLES[gameKey] ?? "Spiel";

  // Initial load
  const loadAll = useCallback(async () => {
    if (!lobbyId) return;
    const { data: lob } = await supabase.from("game_lobbies").select("*").eq("id", lobbyId).maybeSingle();
    if (lob) setLobby(lob as LobbyRow);
    const { data: pls } = await supabase.from("lobby_players").select("user_id,slot").eq("lobby_id", lobbyId).order("slot");
    setPlayers((pls ?? []) as PlayerRow[]);
    const ids = (pls ?? []).map((p: PlayerRow) => p.user_id);
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id,username,minecraft_ign").in("id", ids);
      const map: Record<string, ProfileRow> = {};
      (profs ?? []).forEach((p: ProfileRow) => (map[p.id] = p));
      setProfiles(map);
    }
    const { data: state } = await supabase.from("game_states").select("*").eq("lobby_id", lobbyId).maybeSingle();
    if (state) setGs(state as GameStateRow);
  }, [lobbyId]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  // Realtime subscription
  useEffect(() => {
    if (!lobbyId) return;
    const ch = supabase
      .channel(`game-${lobbyId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_states", filter: `lobby_id=eq.${lobbyId}` }, (p) => {
        setGs(p.new as GameStateRow);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "game_lobbies", filter: `id=eq.${lobbyId}` }, (p) => {
        setLobby(p.new as LobbyRow);
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [lobbyId]);

  // If game state doesn't exist OR is empty (Lobbies inserts {}), populate it.
  // The first non-bot player to load wins the race; the others' update will no-op
  // because the keys would already exist (we check before patching).
  useEffect(() => {
    if (!lobby || players.length < 2 || !user || settled) return;
    const st: any = gs?.state ?? {};
    const stateEmpty = !gs || Object.keys(st).length === 0 || (st.board === undefined && st.itemKey === undefined && st.recipe === undefined && st.question === undefined);
    if (!stateEmpty) return;
    const initial = createInitialState(gameKey, players, lobby);
    if (!gs) {
      void supabase.from("game_states").insert({
        lobby_id: lobby.id,
        game: gameKey,
        status: "active",
        current_turn: players[0].user_id,
        state: initial,
      }).then(() => loadAll());
    } else {
      void supabase.from("game_states")
        .update({ state: initial, current_turn: players[0].user_id, status: "active" })
        .eq("id", gs.id)
        .then(() => loadAll());
    }
  }, [gs, lobby, players, user, gameKey, settled, loadAll]);

  // Settle match when game reports a winner
  useEffect(() => {
    if (!gs || settled || !lobby) return;
    if (gs.winner_id && players.length >= 2) {
      const winner = gs.winner_id;
      const loser = players.find((p) => p.user_id !== winner)?.user_id;
      if (!loser) return;
      setSettled(true);
      void ((supabase.rpc as unknown) as (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>)("settle_match", {
        p_match_id: gs.id,
        p_winner: winner,
        p_loser: loser,
        p_stake: lobby.stake,
      }).then(({ error }) => {
        if (error) console.error("settle_match", error);
        // Mark lobby finished
        void supabase.from("game_lobbies").update({ status: "finished", winner_id: winner }).eq("id", lobby.id);
      });
    }
  }, [gs, settled, lobby, players]);

  /* ---------- Presence heartbeat (so opponent can detect if I leave) ---------- */
  useEffect(() => {
    if (!user || !lobby || gs?.status !== "active") return;
    const beat = () => {
      void supabase.from("online_presence").upsert(
        { user_id: user.id, last_seen: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    };
    beat();
    const id = setInterval(beat, 20_000);
    return () => clearInterval(id);
  }, [user, lobby, gs?.status]);

  /* ---------- Disconnect detection: if opponent offline >60s, claim win ---------- */
  useEffect(() => {
    if (!user || !lobby || !gs || settled || gs.status !== "active") return;
    const opp = players.find((p) => p.user_id !== user.id);
    if (!opp) return;
    const check = async () => {
      const { data } = await supabase
        .from("online_presence")
        .select("last_seen")
        .eq("user_id", opp.user_id)
        .maybeSingle();
      if (!data?.last_seen) return; // never seen → don't auto-claim immediately
      const ageMs = Date.now() - new Date(data.last_seen).getTime();
      if (ageMs > 60_000) {
        // Opponent offline >60s → forfeit_match (server validates again)
        const { error } = await ((supabase.rpc as unknown) as (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ error: unknown }>)("forfeit_match", {
          p_match_id: gs.id,
          p_opponent: opp.user_id,
          p_stake: lobby.stake,
        });
        if (!error) {
          // Mark gs finished so winner_id triggers settled flow
          await supabase
            .from("game_states")
            .update({ status: "finished", winner_id: user.id })
            .eq("id", gs.id);
          await supabase.from("game_lobbies").update({ status: "finished", winner_id: user.id }).eq("id", lobby.id);
          toast.success("Gegner offline — du gewinnst!");
        }
      }
    };
    const id = setInterval(check, 15_000);
    return () => clearInterval(id);
  }, [user, lobby, gs, settled, players]);

  /* Bot auto-play removed — only real players now. */

  const updateState = useCallback(async (mut: (s: any) => void, opts: { winner?: string; nextTurn?: string } = {}) => {
    if (!gs) return;
    const newState = JSON.parse(JSON.stringify(gs.state ?? {}));
    mut(newState);
    const update: any = { state: newState };
    if (opts.winner !== undefined) {
      update.winner_id = opts.winner;
      update.status = opts.winner ? "finished" : "active";
    }
    if (opts.nextTurn !== undefined) update.current_turn = opts.nextTurn;
    const { error } = await supabase.from("game_states").update(update).eq("id", gs.id);
    if (error) toast.error("Sync-Fehler.");
  }, [gs]);

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6">
        <div>
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🔑 ANMELDUNG ERFORDERLICH</h1>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">← STARTSEITE</Link>
        </div>
      </div>
    );
  }

  // Wait until lobby + both players + game_state with a populated state are present.
  // (The init effect above seeds `gs.state` for the first joiner; until that
  // arrives, `gs.state` may be `{}`, which would crash the per-game UIs.)
  const stateReady = !!gs && gs.state && Object.keys(gs.state).length > 0;
  if (!lobby || players.length < 2 || !gs || !stateReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-white/60 mx-auto mb-4" />
          <p className="font-pixel text-[10px] text-white/55">Lade Spiel...</p>
        </div>
      </div>
    );
  }

  const myTurn = gs.current_turn === user.id && gs.status === "active";
  const opponent = players.find((p) => p.user_id !== user.id);
  const oppProfile = opponent ? profiles[opponent.user_id] : null;
  const finished = gs.status === "finished" || !!gs.winner_id;
  const won = finished && gs.winner_id === user.id;
  const oppIgnFinal = oppProfile?.minecraft_ign ?? "";
  // Net payout the WINNER actually receives (loser's stake minus 5% fee).
  // This matches what settle_match credits: payout = stake*2 - floor(stake*0.05) - stake = stake - fee.
  const winnerNet = lobby.stake - Math.floor(lobby.stake * 0.05);

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-4xl">
      <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Zurück
      </Link>

      <div className="text-center mb-6 animate-fade-up">
        <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-2">LIVE MATCH</p>
        <h1 className="font-pixel text-2xl md:text-3xl" style={{ color: "white", textShadow: `0 0 22px ${color}` }}>
          {title.toUpperCase()}
        </h1>
        <p className="text-white/55 text-xs mt-2">
          Pot: <b style={{ color }}>{formatUsd(lobby.stake * 2)}</b> · Gebühr {PLATFORM_FEE_PCT}%
        </p>
      </div>

      <div className="grid grid-cols-3 items-center gap-4 mb-6 animate-fade-up">
        <PlayerBadge ign={profile.minecraft_ign} username={profile.username} label="DU" turn={myTurn} color={color} />
        <div className="text-center">
          {finished ? (
            <p className="font-pixel text-base"
              style={{ color: won ? "hsl(var(--game-green))" : "hsl(var(--game-red))", textShadow: "0 0 14px currentColor" }}>
              {won ? "🏆 GEWONNEN" : "💀 VERLOREN"}
            </p>
          ) : (
            <p className="font-pixel text-sm text-white text-glow-sm">
              {myTurn ? "Du bist dran" : `${oppProfile?.username ?? "Gegner"} ist dran`}
            </p>
          )}
        </div>
        <PlayerBadge
          ign={oppProfile?.minecraft_ign ?? ""}
          username={oppProfile?.username ?? "Gegner"}
          label="GEGNER"
          turn={!myTurn && !finished}
          color={color}
          right
        />
      </div>

      <div className="glass-strong rounded-2xl p-6 sm:p-8 animate-fade-up" style={{ border: `1px solid ${color}33`, boxShadow: `0 0 50px ${color}22` }}>
        {gameKey === "connect4" && <Connect4UI gs={gs} myId={user.id} players={players} updateState={updateState} color={color} />}
        {gameKey === "memory" && <MemoryUI gs={gs} myId={user.id} players={players} updateState={updateState} color={color} />}
        {gameKey === "pixel" && <PixelUI gs={gs} myId={user.id} players={players} updateState={updateState} color={color} profiles={profiles} />}
        {gameKey === "build" && <BuildUI gs={gs} myId={user.id} players={players} updateState={updateState} color={color} profiles={profiles} />}
        {gameKey === "bomb" && <BombUI gs={gs} myId={user.id} players={players} updateState={updateState} color={color} />}
      </div>

      {finished && (
        <div className="mt-8 text-center">
          <button onClick={() => navigate(`/lobbies/${gameKey}`)} className="font-pixel text-[10px] px-6 py-4 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.35)]">
            🔁 NEUE LOBBY
          </button>
        </div>
      )}

      {finished && (
        <VictoryScreen
          won={won}
          myIgn={profile.minecraft_ign}
          oppIgn={oppIgnFinal}
          payout={winnerNet}
          onClose={() => navigate(`/lobbies/${gameKey}`)}
        />
      )}
    </div>
  );
}

/* ============================================================
   Initial state factory per game
   ============================================================ */
function createInitialState(game: GameKey, players: PlayerRow[], _lobby: LobbyRow): any {
  switch (game) {
    case "connect4":
      return { board: Array(42).fill(null), winLine: null };
    case "memory": {
      // 6×6 board → 18 unique items × 2 = 36 cards
      const items = [
        "diamond", "emerald", "apple", "redstone", "gold", "iron",
        "totem", "netherStar", "tnt", "beacon", "ironSword", "netheriteSword",
        "elytra", "trident", "shield", "crossbow", "dragonEgg", "mace",
      ];
      const deck = [...items, ...items];
      // Seeded shuffle
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      return {
        board: deck,
        revealed: Array(36).fill(false),
        flipped: [] as number[],
        scores: Object.fromEntries(players.map((p) => [p.user_id, 0])),
      };
    }
    case "pixel":
      return { round: 1, blur: 18, itemKey: pickPixelItem(), guesses: {}, scores: Object.fromEntries(players.map((p) => [p.user_id, 0])), startedAt: Date.now() };
    case "build":
      return { round: 1, recipe: pickRecipe(), guesses: {}, scores: Object.fromEntries(players.map((p) => [p.user_id, 0])) };
    case "bomb":
      return { question: pickQuestion(), startedAt: Date.now(), answers: {}, lives: Object.fromEntries(players.map((p) => [p.user_id, 3])) };
  }
}

/* ============================================================
   Shared player badge
   ============================================================ */
const PlayerBadge = ({ ign, username, label, turn, color, right }: { ign: string; username: string; label: string; turn: boolean; color: string; right?: boolean }) => (
  <div className={`flex items-center gap-3 ${right ? "flex-row-reverse text-right" : ""}`}>
    <div className="relative h-12 w-12 rounded-lg flex items-center justify-center"
      style={{ background: `${color.replace(")", " / 0.15)")}`, boxShadow: turn ? `0 0 22px ${color}` : "none", transition: "box-shadow 250ms" }}>
      {ign && <img src={`https://mc-heads.net/avatar/${encodeURIComponent(ign)}/48`} alt="" className="h-10 w-10 rounded" style={{ imageRendering: "pixelated" }} />}
    </div>
    <div>
      <p className="font-pixel text-[9px] text-white/50">{label}</p>
      <p className="font-pixel text-[11px] text-white truncate max-w-[110px]">{username}</p>
    </div>
  </div>
);

/* ============================================================
   GAME 1: Connect 4 (7 cols × 6 rows)
   ============================================================ */
const C4_COLS = 7;
const C4_ROWS = 6;
function Connect4UI({ gs, myId, players, updateState, color }: any) {
  const board: (string | null)[] = gs.state.board ?? Array(42).fill(null);
  const winLine: number[] | null = gs.state.winLine ?? null;
  const myTurn = gs.current_turn === myId && gs.status === "active";
  const isP1 = players[0].user_id === myId;
  const myColor = isP1 ? "G" : "E";
  const opp = players.find((p: PlayerRow) => p.user_id !== myId)!;

  const drop = (col: number) => {
    if (!myTurn || gs.status !== "active") return;
    // find lowest empty row in this col
    let row = -1;
    for (let r = C4_ROWS - 1; r >= 0; r--) {
      if (!board[r * C4_COLS + col]) { row = r; break; }
    }
    if (row < 0) return;
    const newBoard = [...board];
    newBoard[row * C4_COLS + col] = myColor;
    const win = checkConnect4(newBoard, row, col, myColor);
    playSound("click");
    void updateState((s: any) => {
      s.board = newBoard;
      s.winLine = win;
    }, { winner: win ? myId : undefined, nextTurn: opp.user_id });
  };

  return (
    <div>
      <div className="grid gap-1.5 mx-auto p-3 rounded-xl"
        style={{ gridTemplateColumns: `repeat(${C4_COLS}, minmax(0, 1fr))`, background: `${color.replace(")", " / 0.18)")}`, maxWidth: 420 }}>
        {/* Click row */}
        {Array.from({ length: C4_COLS }).map((_, c) => (
          <button key={`drop-${c}`} onClick={() => drop(c)} disabled={!myTurn}
            className="h-7 rounded-md font-pixel text-[10px] disabled:opacity-30"
            style={{ background: myTurn ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.05)", color: "white" }}>
            ↓
          </button>
        ))}
        {board.map((v, i) => {
          const win = winLine?.includes(i);
          return (
            <div key={i} className="aspect-square rounded-full flex items-center justify-center"
              style={{
                background: "rgba(0,0,0,0.45)",
                boxShadow: win ? `0 0 16px ${color}, inset 0 0 6px ${color}` : "inset 0 0 4px rgba(0,0,0,0.6)",
                transition: "all 200ms",
              }}>
              {v && (
                <div className="rounded-full" style={{
                  width: "78%", height: "78%",
                  background: v === "G" ? "radial-gradient(circle at 30% 30%, #ffe27a, #d4a017)"
                    : "radial-gradient(circle at 30% 30%, #69ffae, #1a8f4c)",
                  animation: "modalIn 220ms ease-out",
                  boxShadow: win ? `0 0 12px ${color}` : "inset 0 -2px 3px rgba(0,0,0,0.4)",
                }} />
              )}
            </div>
          );
        })}
      </div>
      <p className="text-center text-xs text-white/50 mt-4">
        Du spielst <b style={{ color: myColor === "G" ? "#ffd24a" : "#69ffae" }}>{myColor === "G" ? "🟡 GOLD" : "🟢 SMARAGD"}</b> · 4 in einer Reihe gewinnt
      </p>
    </div>
  );
}
function checkConnect4(b: (string | null)[], r: number, c: number, p: string): number[] | null {
  const dirs = [[0,1],[1,0],[1,1],[1,-1]];
  for (const [dr, dc] of dirs) {
    const line: number[] = [r * C4_COLS + c];
    for (let k = 1; k < 4; k++) {
      const nr = r + dr * k, nc = c + dc * k;
      if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS) break;
      if (b[nr * C4_COLS + nc] !== p) break;
      line.push(nr * C4_COLS + nc);
    }
    for (let k = 1; k < 4; k++) {
      const nr = r - dr * k, nc = c - dc * k;
      if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS) break;
      if (b[nr * C4_COLS + nc] !== p) break;
      line.unshift(nr * C4_COLS + nc);
    }
    if (line.length >= 4) return line.slice(0, 4);
  }
  return null;
}

/* ============================================================
   GAME 2: Memory (4×4 = 16 cards)
   ============================================================ */
const MEM_ICONS: Record<string, string> = {
  diamond: MC.diamond, emerald: MC.emerald, apple: MC.apple, redstone: MC.redstone,
  gold: MC.goldIngot, iron: MC.ironIngot, totem: MC.totem, netherStar: MC.netherStar,
  tnt: MC.tnt, beacon: MC.beacon, ironSword: MC.ironSword, netheriteSword: MC.netheriteSword,
  elytra: MC.elytra, trident: MC.trident, shield: MC.shield, crossbow: MC.crossbow,
  dragonEgg: MC.dragonEgg, mace: MC.mace,
};
function MemoryUI({ gs, myId, players, updateState, color }: any) {
  const board: string[] = gs.state.board ?? [];
  const revealed: boolean[] = gs.state.revealed ?? Array(16).fill(false);
  const flipped: number[] = gs.state.flipped ?? [];
  const scores: Record<string, number> = gs.state.scores ?? {};
  const myTurn = gs.current_turn === myId && gs.status === "active";
  const opp = players.find((p: PlayerRow) => p.user_id !== myId)!;

  // 60s per-turn timer. Tracked as turnStartedAt in state, updated by whoever
  // changes the turn. If the active player runs out, they auto-pass + lose
  // any open flip. Only the active player writes the timeout (avoids races).
  const turnStartedAt: number = gs.state.turnStartedAt ?? Date.now();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const TURN_LIMIT = 60_000;
  const remainingMs = Math.max(0, TURN_LIMIT - (now - turnStartedAt));
  const seconds = Math.ceil(remainingMs / 1000);

  useEffect(() => {
    if (!myTurn || remainingMs > 0 || gs.status !== "active") return;
    // Time's up — pass turn, clear any open flip
    void updateState((s: any) => {
      s.flipped = [];
      s.turnStartedAt = Date.now();
    }, { nextTurn: opp.user_id });
  }, [myTurn, remainingMs, gs.status]);

  const flip = (i: number) => {
    if (!myTurn || revealed[i] || flipped.includes(i) || flipped.length >= 2) return;
    playSound("click");
    const newFlipped = [...flipped, i];
    if (newFlipped.length < 2) {
      void updateState((s: any) => { s.flipped = newFlipped; });
      return;
    }
    // 2 flipped → check match
    const [a, b] = newFlipped;
    const match = board[a] === board[b];
    if (match) {
      const newRevealed = [...revealed]; newRevealed[a] = true; newRevealed[b] = true;
      const newScores = { ...scores, [myId]: (scores[myId] ?? 0) + 1 };
      const allDone = newRevealed.every((x) => x);
      let winner: string | undefined;
      if (allDone) {
        // highest score wins
        winner = (Object.entries(newScores) as Array<[string, number]>).sort((x, y) => y[1] - x[1])[0][0];
      }
      void updateState((s: any) => {
        s.flipped = [];
        s.revealed = newRevealed;
        s.scores = newScores;
        s.turnStartedAt = Date.now();
      }, { winner, nextTurn: myId }); // matcher plays again
    } else {
      // Mismatch: show briefly via flipped state, then clear + pass turn
      void updateState((s: any) => { s.flipped = newFlipped; }).then(() => {
        setTimeout(() => {
          void updateState((s: any) => { s.flipped = []; s.turnStartedAt = Date.now(); }, { nextTurn: opp.user_id });
        }, 1200);
      });
    }
  };

  const myScore = scores[myId] ?? 0;
  const oppScore = scores[opp.user_id] ?? 0;
  const danger = seconds <= 10;

  return (
    <div>
      <div className="flex justify-around items-center mb-4 font-pixel text-[10px] text-white/70 gap-3">
        <span>DU: <b style={{ color }}>{myScore}</b></span>
        <span
          className={danger ? "animate-pulse" : ""}
          style={{
            color: danger ? "hsl(var(--game-red))" : color,
            textShadow: `0 0 10px currentColor`,
            fontSize: 14,
          }}
        >
          ⏳ {seconds}s
        </span>
        <span>GEGNER: <b style={{ color }}>{oppScore}</b></span>
      </div>
      <div className="grid grid-cols-6 gap-2 max-w-2xl mx-auto">
        {board.map((key, i) => {
          const isOpen = revealed[i] || flipped.includes(i);
          return (
            <button key={i} onClick={() => flip(i)} disabled={!myTurn || isOpen}
              className="aspect-square rounded-lg border flex items-center justify-center transition-all"
              style={{
                background: revealed[i] ? `${color.replace(")", " / 0.18)")}` : isOpen ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.05)",
                borderColor: isOpen ? color : "rgba(255,255,255,0.15)",
                boxShadow: isOpen ? `0 0 14px ${color}` : "none",
                opacity: revealed[i] ? 0.55 : 1,
              }}>
              {isOpen ? <MItem src={MEM_ICONS[key]} size={28} glow={color} /> : <span className="font-pixel text-white/40 text-sm">?</span>}
            </button>
          );
        })}
      </div>
      <p className="text-center text-xs text-white/50 mt-4">Finde Paare — wer mehr findet, gewinnt!</p>
    </div>
  );
}

/* ============================================================
   GAME 3: Pixel-Game (guess the item)
   ============================================================ */
const PIXEL_ITEMS = [
  { key: "diamond", name: "Diamant", src: MC.diamond },
  { key: "sword", name: "Schwert", src: MC.netheriteSword },
  { key: "apple", name: "Goldener Apfel", src: MC.apple },
  { key: "totem", name: "Totem", src: MC.totem },
  { key: "beacon", name: "Beacon", src: MC.beacon },
  { key: "tnt", name: "TNT", src: MC.tnt },
  { key: "emerald", name: "Smaragd", src: MC.emerald },
  { key: "redstone", name: "Redstone", src: MC.redstone },
  { key: "netherStar", name: "Nether-Stern", src: MC.netherStar },
  { key: "elytra", name: "Elytra", src: MC.elytra },
  { key: "trident", name: "Dreizack", src: MC.trident },
  { key: "mace", name: "Streitkolben", src: MC.mace },
  { key: "shield", name: "Schild", src: MC.shield },
  { key: "ancientDebris", name: "Antiker Schutt", src: MC.ancientDebris },
  { key: "dragonEgg", name: "Drachenei", src: MC.dragonEgg },
  { key: "enchantedBook", name: "Verzaubertes Buch", src: MC.enchantedBook },
];
function pickPixelItem() { return PIXEL_ITEMS[Math.floor(Math.random() * PIXEL_ITEMS.length)].key; }

function PixelUI({ gs, myId, players, updateState, color }: any) {
  const itemKey: string = gs.state.itemKey;
  const item = PIXEL_ITEMS.find((x) => x.key === itemKey)!;
  const startedAt: number = gs.state.startedAt ?? Date.now();
  const guesses: Record<string, string> = gs.state.guesses ?? {};
  const scores: Record<string, number> = gs.state.scores ?? {};
  const round: number = gs.state.round ?? 1;
  const opp = players.find((p: PlayerRow) => p.user_id !== myId)!;
  const myGuessed = !!guesses[myId];

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  // Blur: starts at 18, decreases to 0 over 12 seconds
  const elapsed = (now - startedAt) / 1000;
  const blur = Math.max(0, 18 - elapsed * 1.5);

  const guess = (key: string) => {
    if (myGuessed || gs.status !== "active") return;
    playSound("click");
    const correct = key === itemKey;
    const newGuesses = { ...guesses, [myId]: key };
    const newScores = { ...scores };
    if (correct) newScores[myId] = (newScores[myId] ?? 0) + 1;
    const bothGuessed = newGuesses[opp.user_id] !== undefined;
    if (bothGuessed || correct) {
      // Round ends — check if game over (3 rounds)
      if (round >= 3 || correct) {
        if (round >= 3) {
          const winner = (newScores[myId] ?? 0) > (newScores[opp.user_id] ?? 0) ? myId
            : (newScores[opp.user_id] ?? 0) > (newScores[myId] ?? 0) ? opp.user_id : undefined;
          void updateState((s: any) => { s.guesses = newGuesses; s.scores = newScores; }, { winner });
        } else {
          // Next round
          void updateState((s: any) => {
            s.scores = newScores;
            s.guesses = {};
            s.round = round + 1;
            s.itemKey = pickPixelItem();
            s.startedAt = Date.now();
          });
        }
      } else {
        void updateState((s: any) => { s.guesses = newGuesses; s.scores = newScores; });
      }
    } else {
      void updateState((s: any) => { s.guesses = newGuesses; });
    }
  };

  const myScore = scores[myId] ?? 0;
  const oppScore = scores[opp.user_id] ?? 0;

  return (
    <div>
      <div className="flex justify-between mb-4 font-pixel text-[10px] text-white/70">
        <span>RUNDE {round}/3</span>
        <span>DU {myScore} : {oppScore} GEGNER</span>
      </div>
      <div className="flex items-center justify-center mb-6 h-[180px]">
        <MItem src={item.src} size={120} style={{ filter: `blur(${blur}px)`, transition: "filter 200ms" }} glow={color} />
      </div>
      <div className="grid grid-cols-4 gap-2">
        {PIXEL_ITEMS.map((it) => {
          const myAnswer = guesses[myId] === it.key;
          return (
            <button key={it.key} onClick={() => guess(it.key)} disabled={myGuessed}
              className="p-3 rounded-lg flex flex-col items-center gap-1 transition-all glass disabled:opacity-50"
              style={{
                border: `1px solid ${myAnswer ? color : "rgba(255,255,255,0.1)"}`,
                boxShadow: myAnswer ? `0 0 16px ${color}` : "none",
              }}>
              <MItem src={it.src} size={28} />
              <span className="font-pixel text-[8px] text-white/80">{it.name}</span>
            </button>
          );
        })}
      </div>
      {myGuessed && <p className="text-center text-xs text-white/50 mt-4">✓ Antwort gesendet — warte auf Gegner...</p>}
    </div>
  );
}

/* ============================================================
   GAME 4: Build-Game (guess the recipe result)
   ============================================================ */
const STICK = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.20.4/assets/minecraft/textures/item/stick.png";
const PLANK = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.20.4/assets/minecraft/textures/block/oak_planks.png";
const RECIPES = [
  { ingredients: { 1: MC.diamond, 4: MC.diamond, 7: STICK }, result: "sword", resultName: "Diamant-Schwert", resultSrc: MC.sword },
  { ingredients: { 0: MC.diamond, 1: MC.diamond, 2: MC.diamond, 4: STICK, 7: STICK }, result: "pick", resultName: "Diamant-Spitzhacke", resultSrc: MC.pick },
  { ingredients: { 0: MC.diamond, 1: MC.diamond, 2: MC.diamond, 3: MC.diamond, 4: MC.diamond, 5: MC.diamond, 6: MC.diamond, 7: MC.diamond, 8: MC.diamond }, result: "diamondBlock", resultName: "Diamant-Block", resultSrc: MC.diamondBlock },
  { ingredients: { 0: PLANK, 1: MC.ironIngot, 2: PLANK, 3: PLANK, 4: PLANK, 5: PLANK, 7: PLANK }, result: "shield", resultName: "Schild", resultSrc: MC.shield },
  { ingredients: { 0: MC.goldIngot, 1: MC.goldIngot, 2: MC.goldIngot, 3: MC.goldIngot, 5: MC.goldIngot, 6: MC.goldIngot, 7: MC.goldIngot, 8: MC.goldIngot, 4: MC.apple }, result: "apple", resultName: "Goldener Apfel", resultSrc: MC.apple },
  { ingredients: { 0: MC.ironIngot, 1: MC.ironIngot, 2: MC.ironIngot, 4: MC.ironIngot, 7: MC.ironIngot }, result: "anvil", resultName: "Amboss", resultSrc: MC.ironIngot },
  { ingredients: { 0: MC.goldIngot, 1: MC.goldIngot, 2: MC.goldIngot, 4: MC.goldIngot, 7: MC.goldIngot }, result: "goldHelmet", resultName: "Gold-Helm", resultSrc: MC.goldIngot },
  { ingredients: { 4: MC.netherStar, 0: MC.diamond, 1: MC.diamond, 2: MC.diamond, 3: MC.diamond, 5: MC.diamond, 6: MC.diamond, 7: MC.diamond, 8: MC.diamond }, result: "beacon", resultName: "Beacon", resultSrc: MC.beacon },
];
function pickRecipe() { return Math.floor(Math.random() * RECIPES.length); }

function BuildUI({ gs, myId, players, updateState, color }: any) {
  const recipeIdx: number = gs.state.recipe ?? 0;
  const recipe = RECIPES[recipeIdx];
  const round: number = gs.state.round ?? 1;
  const guesses: Record<string, string> = gs.state.guesses ?? {};
  const scores: Record<string, number> = gs.state.scores ?? {};
  const opp = players.find((p: PlayerRow) => p.user_id !== myId)!;
  const myGuessed = !!guesses[myId];

  const guess = (key: string) => {
    if (myGuessed || gs.status !== "active") return;
    playSound("click");
    const correct = key === recipe.result;
    const newGuesses = { ...guesses, [myId]: key };
    const newScores = { ...scores };
    if (correct) newScores[myId] = (newScores[myId] ?? 0) + 1;

    if (correct || newGuesses[opp.user_id] !== undefined) {
      if (round >= 3) {
        const winner = (newScores[myId] ?? 0) > (newScores[opp.user_id] ?? 0) ? myId
          : (newScores[opp.user_id] ?? 0) > (newScores[myId] ?? 0) ? opp.user_id : undefined;
        void updateState((s: any) => { s.guesses = newGuesses; s.scores = newScores; }, { winner });
      } else {
        void updateState((s: any) => {
          s.scores = newScores; s.guesses = {}; s.round = round + 1; s.recipe = pickRecipe();
        });
      }
    } else {
      void updateState((s: any) => { s.guesses = newGuesses; });
    }
  };

  const myScore = scores[myId] ?? 0;
  const oppScore = scores[opp.user_id] ?? 0;

  return (
    <div>
      <div className="flex justify-between mb-4 font-pixel text-[10px] text-white/70">
        <span>RUNDE {round}/3</span>
        <span>DU {myScore} : {oppScore} GEGNER</span>
      </div>
      <p className="text-center text-sm text-white/65 mb-3">Welches Item entsteht aus diesem Rezept?</p>
      <div className="grid grid-cols-3 gap-2 w-[180px] mx-auto mb-6 p-3 rounded-xl"
        style={{ background: `${color.replace(")", " / 0.15)")}` }}>
        {Array.from({ length: 9 }).map((_, i) => {
          const item = (recipe.ingredients as any)[i];
          return (
            <div key={i} className="aspect-square rounded-md border border-white/15 flex items-center justify-center bg-white/5">
              {item && <MItem src={item} size={28} glow={color} />}
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {RECIPES.map((r) => {
          const mine = guesses[myId] === r.result;
          return (
            <button key={r.result} onClick={() => guess(r.result)} disabled={myGuessed}
              className="p-3 rounded-lg flex flex-col items-center gap-2 glass disabled:opacity-50"
              style={{ border: `1px solid ${mine ? color : "rgba(255,255,255,0.1)"}`, boxShadow: mine ? `0 0 16px ${color}` : "none" }}>
              <MItem src={r.resultSrc} size={32} />
              <span className="font-pixel text-[8px] text-white/80 text-center">{r.resultName}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   GAME 5: Bomb Party (Minecraft trivia, fastest correct = win)
   ============================================================ */
const QUESTIONS = [
  { q: "Was droppt ein Blaze?", a: "Blaze Rod", opts: ["Knochen", "Blaze Rod", "Feuer", "Kohle"] },
  { q: "Was macht Looting III?", a: "Mehr Drops von Mobs", opts: ["Mehr EXP", "Mehr Drops von Mobs", "Schnelleres Abbauen", "Mehr Schaden"] },
  { q: "Was macht Silk Touch?", a: "Blöcke droppen sich selbst", opts: ["Blöcke droppen sich selbst", "Mehr Drops", "Schnelleres Abbauen", "Keine Haltbarkeit"] },
  { q: "Was macht Mending?", a: "Repariert Items mit EXP", opts: ["Repariert Items mit EXP", "Macht Items unzerstörbar", "Verdoppelt Haltbarkeit", "Repariert mit Gold"] },
  { q: "Wie viele Holzbretter für eine Truhe?", a: "8", opts: ["4", "6", "8", "10"] },
  { q: "Was droppt ein Wither Skeleton selten?", a: "Wither Skull", opts: ["Wither Skull", "Knochen", "Kohle", "Schwert"] },
  { q: "Was droppt ein Enderman?", a: "Ender Pearl", opts: ["Ender Pearl", "Chorus Fruit", "End Stone", "End Crystal"] },
  { q: "Wie kommt man ins End?", a: "End Portal im Stronghold aktivieren", opts: ["End Portal im Stronghold aktivieren", "Ender Pearl werfen", "Befehl eingeben", "End Crystal bauen"] },
  { q: "Was macht Fortune III am Erz?", a: "Mehr Drops", opts: ["Mehr EXP", "Mehr Drops", "Schnelleres Abbauen", "Doppelter Schaden"] },
  { q: "Was ist das härteste normale Material?", a: "Obsidian", opts: ["Obsidian", "Bedrock", "Ancient Debris", "Netherite Block"] },
  { q: "Was droppt ein Phantom?", a: "Phantom Membrane", opts: ["Phantom Membrane", "Feder", "Knochen", "Leder"] },
  { q: "Was macht ein Beacon?", a: "Gibt Effekte in der Umgebung", opts: ["Gibt Effekte in der Umgebung", "Teleportiert Spieler", "Schützt vor Mobs", "Zeigt Koordinaten"] },
  { q: "Was ist Ancient Debris?", a: "Netherit-Erz im Nether", opts: ["Netherit-Erz im Nether", "Diamanterz im End", "Seltener Stein", "Nether Quartz"] },
  { q: "Was macht Aqua Affinity?", a: "Schnelleres Abbauen unter Wasser", opts: ["Schnelleres Abbauen unter Wasser", "Schnelleres Schwimmen", "Wasserdichtigkeit", "Mehr Sicht"] },
  { q: "In welchem Biom spawnt ein Eisbär?", a: "Alle Schneebiome", opts: ["Taiga", "Eisebene", "Tiefschnee-Taiga", "Alle Schneebiome"] },
  { q: "Was macht Soul Sand?", a: "Verlangsamt Spieler darauf", opts: ["Verlangsamt Spieler darauf", "Gibt Schaden", "Teleportiert", "Erhellt den Weg"] },
  { q: "Was droppt ein Slime?", a: "Slimeball", opts: ["Slimeball", "Grüner Farbstoff", "Schleim Block", "Gifttrank"] },
  { q: "Was ist ein Stronghold?", a: "Festung mit End Portal", opts: ["Dungeon", "Festung mit End Portal", "Nether Festung", "Ozean Monument"] },
  { q: "Was macht Respiration III?", a: "Längeres Atemhalten unter Wasser", opts: ["Längeres Atemhalten unter Wasser", "Schnelleres Schwimmen", "Feuerresistenz", "Mehr HP"] },
  { q: "Was droppt ein Fox?", a: "Was es im Maul hält", opts: ["Was es im Maul hält", "Fell", "Beeren", "Nichts"] },
  { q: "Was ist ein Villager?", a: "Handels-NPC", opts: ["Handels-NPC", "Feindliches Mob", "Boss Mob", "Passives Tier"] },
  { q: "Was braucht man für einen Bogen?", a: "3 Stöcke + 3 String", opts: ["3 Stöcke + 2 String", "3 Stöcke + 3 String", "2 Stöcke + 3 String", "4 Stöcke + 2 String"] },
  { q: "Was droppt ein Ghast?", a: "Ghast Tear + Schießpulver", opts: ["Ghast Tear + Schießpulver", "Schießpulver", "Blaze Rod", "Leder"] },
  { q: "Was macht Infinity bei Bögen?", a: "Unendliche Pfeile", opts: ["Unendliche Pfeile", "Mehr Schaden", "Schnelleres Schießen", "Pfeile kommen zurück"] },
  { q: "Was macht Thorns?", a: "Schaden beim Angreifer", opts: ["Mehr Rüstung", "Schaden beim Angreifer", "Mehr HP", "Feuerresistenz"] },
  { q: "Was droppt ein Warden?", a: "Sculk Catalyst", opts: ["Nichts", "Ancient Debris", "Sculk Catalyst", "Netherite Ingot"] },
  { q: "Was macht Chorus Fruit?", a: "Teleportiert zufällig", opts: ["Teleportiert zufällig", "Gibt Hunger", "Gibt Sprung-Boost", "Heilt komplett"] },
  { q: "Was sind Shulker?", a: "Mob im End das Shulker Shells droppt", opts: ["Mob im End das Shulker Shells droppt", "Mob im Nether", "Passives Mob", "Boss Mob"] },
  { q: "Was macht Efficiency V?", a: "Maximales Abbauen", opts: ["Maximales Abbauen", "Schaden +", "Haltbarkeit +", "Glück +"] },
  { q: "Was droppt ein Drowned selten?", a: "Trident", opts: ["Trident", "Fisch", "Nautilus Shell", "Kupfer"] },
  { q: "Was macht ein Observer?", a: "Erkennt Block-Updates", opts: ["Erkennt Block-Updates", "Speichert Items", "Zählt Items", "Vergleicht Blöcke"] },
  { q: "Was braucht man für TNT?", a: "5 Schießpulver + 4 Sand", opts: ["5 Sand + 4 Schießpulver", "4 Sand + 5 Schießpulver", "3 Sand + 6 Schießpulver", "5 Schießpulver + 4 Sand"] },
  { q: "Was braucht man für einen Ofen?", a: "8 Cobblestone", opts: ["6 Cobblestone", "8 Cobblestone", "4 Stone", "8 Stone"] },
  { q: "Was droppt ein Spider?", a: "Faden + Spinnenauge", opts: ["Faden + Spinnenauge", "Leder", "Knochen", "Giftflasche"] },
  { q: "Wie viele Materialien für einen Helm?", a: "5", opts: ["4", "5", "6", "8"] },
  { q: "Was braucht man für eine Fackel?", a: "1 Kohle + 1 Stock", opts: ["1 Kohle + 1 Stock", "2 Kohle + 1 Stock", "1 Kohle + 2 Stöcke", "1 Redstone + 1 Stock"] },
  { q: "Was craftet man aus 8 Cobblestone?", a: "Ofen", opts: ["Ofen", "Truhe", "Verzauberungstisch", "Amboss"] },
  { q: "Was braucht man für einen Kompass?", a: "4 Eisen + 1 Redstone", opts: ["4 Eisen + 1 Redstone", "4 Gold + 1 Redstone", "3 Eisen + 1 Magnet", "4 Eisen + 1 Glowstone"] },
  { q: "Wie viele Eisenbarren für eine Brustplatte?", a: "8", opts: ["6", "7", "8", "9"] },
  { q: "Was braucht man für einen Eimer?", a: "3 Eisen", opts: ["2 Eisen", "3 Eisen", "4 Eisen", "5 Eisen"] },
  { q: "Was braucht man für einen Goldenen Apfel?", a: "8 Gold + 1 Apfel", opts: ["8 Gold + 1 Apfel", "6 Gold + 1 Apfel", "4 Gold + 1 Apfel", "8 Gold + 1 Goldapfel"] },
  { q: "In welchem Jahr wurde Minecraft veröffentlicht?", a: "2011", opts: ["2009", "2010", "2011", "2012"] },
  { q: "Wie heißt der Endgegner?", a: "Ender Dragon", opts: ["Wither", "Ender Dragon", "Elder Guardian", "Warden"] },
  { q: "Was ist das seltenste Erz?", a: "Emerald", opts: ["Diamond", "Emerald", "Netherite", "Ancient Debris"] },
  { q: "Was macht ein Nether Portal?", a: "Teleportiert in den Nether", opts: ["Teleportiert in den Nether", "Teleportiert ins End", "Teleportiert zur Basis", "Gibt Items"] },
  { q: "Was braucht man für einen Amboss?", a: "3 Eisenblöcke + 4 Eisenbarren", opts: ["3 Eisenblöcke + 4 Eisenbarren", "4 Eisenblöcke + 3 Barren", "2 Blöcke + 6 Barren", "5 Eisenblöcke"] },
  { q: "Was ist ein Raid?", a: "Angriff von Illager auf Dorf", opts: ["Angriff von Illager auf Dorf", "Zombie-Apokalypse", "Nether-Invasion", "Boss-Kampf"] },
  { q: "Was macht ein Totem of Undying?", a: "Verhindert einmal den Tod", opts: ["Verhindert einmal den Tod", "Gibt Unsterblichkeit", "Heilt komplett", "Gibt alle Effekte"] },
  { q: "Was macht Sculk Sensor?", a: "Erkennt Vibrationen und Geräusche", opts: ["Erkennt Vibrationen und Geräusche", "Gibt Licht", "Schießt Projektile", "Teleportiert Mobs"] },
  { q: "Was ist ein Allay?", a: "Mob das Items sammelt für dich", opts: ["Mob das Items sammelt für dich", "Feindliches Flug-Mob", "Nether Mob", "Dorf-Mob"] },
  { q: "Welcher Block leuchtet am hellsten?", a: "Glowstone", opts: ["Glowstone", "Beacon", "Sea Lantern", "Lantern"] },
  { q: "Was ist ein Warden?", a: "Stärkstes Mob im Deep Dark", opts: ["Stärkstes Mob im Deep Dark", "Nether Boss", "End Boss", "Wasser Boss"] },
  { q: "Was macht ein Grindstone?", a: "Repariert Items + entfernt Verzauberungen", opts: ["Repariert Items + entfernt Verzauberungen", "Craftet Schwerter", "Schleift Blöcke", "Gibt EXP"] },
  { q: "Kann man einen Trident craften?", a: "Nein nur von Drowned droppen", opts: ["Nein nur von Drowned droppen", "Ja aus Prismarin", "Ja aus Iron", "Ja aus Netherite"] },
  { q: "Was macht Feather Falling IV?", a: "Reduziert Fallschaden", opts: ["Reduziert Fallschaden", "Erhöht Sprungweite", "Gibt Slow Fall", "Macht Immune gegen Fallen"] },
  { q: "In welchem Biom spawnen Pilzkühe?", a: "Pilzfelder", opts: ["Pilzfelder", "Sumpf", "Dschungel", "Savanne"] },
  { q: "Was braucht man für eine Leiter?", a: "7 Stöcke", opts: ["6 Stöcke", "7 Stöcke", "8 Stöcke", "5 Stöcke + 1 Planke"] },
  { q: "Wie viele Dimensionen gibt es?", a: "3", opts: ["2", "3", "4", "5"] },
  { q: "Was macht ein Smithing Table?", a: "Upgraded Rüstung zu Netherite", opts: ["Upgraded Rüstung zu Netherite", "Repariert Werkzeuge", "Craftet spezielle Items", "Schmiedet Waffen"] },
  { q: "Was droppt ein Witch?", a: "Tränke + Zucker + Stöcke", opts: ["Tränke + Zucker + Stöcke", "Pilze", "Knochen", "Spinnenauge"] },
  { q: "Wo findet man Wüstentempel?", a: "Wüste", opts: ["Savanne", "Wüste", "Badlands", "Dschungel"] },
  { q: "Was macht ein Conduit?", a: "Gibt Unterwasser-Effekte", opts: ["Gibt Unterwasser-Effekte", "Teleportiert", "Gibt Feuerresistenz", "Macht Nacht zu Tag"] },
  { q: "Was droppt ein Elder Guardian?", a: "Prismarin-Scherben + Wet Sponge", opts: ["Prismarin-Scherben + Wet Sponge", "Prismarin", "Fisch", "Trident"] },
  { q: "Was droppt ein Piglin Brute?", a: "Goldene Axt", opts: ["Gold", "Goldene Axt", "Goldene Rüstung", "Nichts"] },
  { q: "Was macht Warped Forest besonders?", a: "Keine feindlichen Mobs außer Endermen", opts: ["Keine feindlichen Mobs außer Endermen", "Nur Ghasts spawnen", "Viel Gold", "Chorus Plants"] },
  { q: "Was ist ein Sniffer?", a: "Ältestes Mob das seltene Samen ausgraben kann", opts: ["Ältestes Mob das seltene Samen ausgraben kann", "Wasserver-Mob", "Nether Mob", "End Mob"] },
  { q: "Was macht ein Camel?", a: "Kann 2 Spieler tragen", opts: ["Kann 2 Spieler tragen", "Kann springen", "Kann schwimmen", "Kann fliegen"] },
  { q: "Was braucht man für Papier?", a: "3 Zuckerrohr in einer Reihe", opts: ["3 Zuckerrohr in einer Reihe", "2 Zuckerrohr", "4 Zuckerrohr", "3 Zuckerrohr L-Form"] },
  { q: "Was macht ein Comparator?", a: "Vergleicht Signalstärken", opts: ["Vergleicht Signalstärken", "Verstärkt Signal", "Invertiert Signal", "Verzögert Signal"] },
  { q: "Wie weit reicht ein Redstone-Signal?", a: "15 Blöcke", opts: ["8 Blöcke", "15 Blöcke", "16 Blöcke", "32 Blöcke"] },
];
function pickQuestion() { return Math.floor(Math.random() * QUESTIONS.length); }

function BombUI({ gs, myId, players, updateState, color }: any) {
  const qIdx: number = gs?.state?.question ?? 0;
  const q = QUESTIONS[qIdx] ?? QUESTIONS[0];
  const startedAt: number = gs?.state?.startedAt ?? Date.now();
  const answers: Record<string, string> = gs?.state?.answers ?? {};
  const lives: Record<string, number> = gs?.state?.lives ?? {};
  const opp = players.find((p: PlayerRow) => p.user_id !== myId);
  if (!opp) return null;

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const TIME_LIMIT = 10000;
  const remaining = Math.max(0, TIME_LIMIT - (now - startedAt));
  const seconds = Math.ceil(remaining / 1000);
  const myAnswered = answers[myId] !== undefined;

  // Time out → lose a life
  useEffect(() => {
    if (remaining > 0 || gs.status !== "active") return;
    if (myAnswered) return;
    // I haven't answered — I lose a life. Only the affected player writes.
    const newLives = { ...lives, [myId]: Math.max(0, (lives[myId] ?? 3) - 1) };
    const winner = newLives[myId] <= 0 ? opp.user_id : undefined;
    void updateState((s: any) => {
      s.lives = newLives;
      s.answers = {};
      s.question = pickQuestion();
      s.startedAt = Date.now();
    }, { winner });
  }, [remaining, myAnswered, gs.status]);

  const answer = (val: string) => {
    if (myAnswered || gs.status !== "active") return;
    playSound("click");
    const correct = val === q.a;
    const newAnswers = { ...answers, [myId]: val };
    const newLives = { ...lives };
    if (!correct) newLives[myId] = Math.max(0, (newLives[myId] ?? 3) - 1);
    const winner = newLives[myId] <= 0 ? opp.user_id
      : newLives[opp.user_id] <= 0 ? myId : undefined;

    if (correct) {
      // Next question immediately
      void updateState((s: any) => {
        s.lives = newLives;
        s.answers = {};
        s.question = pickQuestion();
        s.startedAt = Date.now();
      }, { winner });
    } else {
      void updateState((s: any) => { s.answers = newAnswers; s.lives = newLives; }, { winner });
    }
  };

  const myLives = lives[myId] ?? 3;
  const oppLives = lives[opp.user_id] ?? 3;
  const danger = seconds <= 3;

  return (
    <div>
      <div className="flex justify-around mb-4 font-pixel text-[10px] text-white/70">
        <span>DU: {"❤️".repeat(myLives)}{"🖤".repeat(3 - myLives)}</span>
        <span>GEGNER: {"❤️".repeat(oppLives)}{"🖤".repeat(3 - oppLives)}</span>
      </div>
      <div className="text-center mb-6">
        <div className={danger ? "animate-bomb-shake inline-block" : "inline-block"}>
          <MItem src={MC.tnt} size={80} glow={color} style={{ filter: `drop-shadow(0 0 ${danger ? 24 : 14}px ${color})` }} />
        </div>
        <p className="font-pixel text-2xl mt-3" style={{ color, textShadow: `0 0 18px ${color}` }}>
          {seconds}s
        </p>
      </div>
      <p className="text-center font-pixel text-xl text-white mb-6 text-glow-sm">{q.q}</p>
      <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
        {q.opts.map((v) => {
          const mine = answers[myId] === v;
          return (
            <button key={v} onClick={() => answer(v)} disabled={myAnswered}
              className="font-pixel text-base px-4 py-4 rounded-xl glass disabled:opacity-50 transition-all"
              style={{
                border: `2px solid ${mine ? color : "rgba(255,255,255,0.15)"}`,
                boxShadow: mine ? `0 0 18px ${color}` : "none",
                color: "white",
              }}>
              {v}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* Bot helpers removed — real players only. */

