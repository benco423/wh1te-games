import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, X, Circle, ArrowLeft, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound";
import { VictoryScreen } from "@/components/games/VictoryScreen";

type Match = {
  id: string;
  player_x: string;
  player_o: string;
  board: string[];
  current_turn: "X" | "O";
  status: "active" | "finished";
  winner: string | null;
  winning_line: number[] | null;
  updated_at: string;
};

type ProfileLite = { id: string; username: string; minecraft_ign: string };

const WIN_LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function detectWin(board: string[]): { winner: "X" | "O" | "draw" | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as "X" | "O", line };
    }
  }
  if (board.every((c) => c)) return { winner: "draw", line: null };
  return { winner: null, line: null };
}

export default function PlayTicTacToe() {
  const { matchId } = useParams<{ matchId?: string }>();
  const navigate = useNavigate();
  const { user, profile, loading: authLoading } = useAuth();

  const [searching, setSearching] = useState(false);
  const [match, setMatch] = useState<Match | null>(null);
  const [opponent, setOpponent] = useState<ProfileLite | null>(null);
  const queueIdRef = useRef<string | null>(null);
  const settledRef = useRef(false);
  const [showVictory, setShowVictory] = useState(false);
  const [opponentLastSeen, setOpponentLastSeen] = useState<number | null>(null);

  /* ---------------- MATCHMAKING ---------------- */

  const startSearch = async () => {
    if (!user) return;
    setSearching(true);
    playSound("click");
    try {
      // Look for an existing waiting opponent
      const { data: waiting } = await (supabase.from("matchmaking_queue" as never) as any)
        .select("*")
        .eq("game", "tictactoe")
        .is("match_id", null)
        .neq("user_id", user.id)
        .order("joined_at", { ascending: true })
        .limit(1);

      if (waiting && waiting.length > 0) {
        const opp = waiting[0];
        // Create match (random side assignment)
        const xId = Math.random() < 0.5 ? user.id : opp.user_id;
        const oId = xId === user.id ? opp.user_id : user.id;
        const { data: newMatch, error: merr } = await (supabase.from("tictactoe_matches" as never) as any)
          .insert({
            player_x: xId,
            player_o: oId,
            board: ["", "", "", "", "", "", "", "", ""],
            current_turn: "X",
            status: "active",
          })
          .select()
          .maybeSingle();
        if (merr || !newMatch) throw merr ?? new Error("match create failed");

        // Update opponent's queue entry to point at this match (so they get notified)
        await (supabase.from("matchmaking_queue" as never) as any)
          .update({ match_id: newMatch.id })
          .eq("id", opp.id);

        navigate(`/play/tictactoe/${newMatch.id}`);
        return;
      }

      // No opponent → join queue & wait
      const { data: q, error: qerr } = await (supabase.from("matchmaking_queue" as never) as any)
        .upsert({ user_id: user.id, game: "tictactoe", match_id: null }, { onConflict: "user_id,game" })
        .select()
        .maybeSingle();
      if (qerr || !q) throw qerr ?? new Error("queue join failed");
      queueIdRef.current = q.id;
    } catch (e) {
      console.error(e);
      toast.error("Matchmaking fehlgeschlagen.");
      setSearching(false);
    }
  };

  const cancelSearch = async () => {
    if (!user) return;
    await (supabase.from("matchmaking_queue" as never) as any)
      .delete()
      .eq("user_id", user.id)
      .eq("game", "tictactoe");
    setSearching(false);
    queueIdRef.current = null;
  };

  // Watch own queue entry — when match_id becomes set, navigate to the match
  useEffect(() => {
    if (!searching || !user) return;
    const ch = supabase
      .channel(`mm-self-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "matchmaking_queue",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const row = payload.new as { match_id: string | null };
          if (row.match_id) {
            navigate(`/play/tictactoe/${row.match_id}`);
          }
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [searching, user, navigate]);

  /* ---------------- LIVE MATCH ---------------- */

  // Load match + opponent profile
  useEffect(() => {
    if (!matchId || !user) return;
    let cancel = false;

    const loadMatch = async () => {
      const { data, error } = await (supabase.from("tictactoe_matches" as never) as any)
        .select("*")
        .eq("id", matchId)
        .maybeSingle();
      if (cancel) return;
      if (error || !data) {
        toast.error("Match nicht gefunden.");
        navigate("/play/tictactoe");
        return;
      }
      setMatch(data as Match);

      const oppId = data.player_x === user.id ? data.player_o : data.player_x;
      const { data: prof } = await supabase
        .from("profiles")
        .select("id,username,minecraft_ign")
        .eq("id", oppId)
        .maybeSingle();
      if (!cancel && prof) setOpponent(prof as ProfileLite);

      // Clean up own queue entry now that we are in a match
      await (supabase.from("matchmaking_queue" as never) as any)
        .delete()
        .eq("user_id", user.id)
        .eq("game", "tictactoe");
    };
    void loadMatch();

    const ch = supabase
      .channel(`ttt-${matchId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tictactoe_matches", filter: `id=eq.${matchId}` },
        (payload) => {
          setMatch(payload.new as Match);
        }
      )
      .subscribe();

    return () => {
      cancel = true;
      void supabase.removeChannel(ch);
    };
  }, [matchId, user, navigate]);

  /* ---------------- DERIVED STATE ---------------- */

  const mySide = useMemo<"X" | "O" | null>(() => {
    if (!match || !user) return null;
    if (match.player_x === user.id) return "X";
    if (match.player_o === user.id) return "O";
    return null;
  }, [match, user]);

  const isMyTurn = match && mySide && match.status === "active" && match.current_turn === mySide;

  /* ---------------- PRESENCE HEARTBEAT (in-match) ---------------- */
  useEffect(() => {
    if (!user || !match || match.status !== "active") return;
    const ping = () => {
      void supabase.from("online_presence")
        .upsert({ user_id: user.id, last_seen: new Date().toISOString() }, { onConflict: "user_id" });
    };
    ping();
    const id = setInterval(ping, 20_000);
    return () => clearInterval(id);
  }, [user, match]);

  /* ---------------- WATCH OPPONENT PRESENCE → forfeit if offline > 60s ---------------- */
  useEffect(() => {
    if (!match || match.status !== "active" || !user || !opponent) return;
    const oppId = match.player_x === user.id ? match.player_o : match.player_x;
    const check = async () => {
      const { data } = await supabase
        .from("online_presence")
        .select("last_seen")
        .eq("user_id", oppId)
        .maybeSingle();
      const ts = data?.last_seen ? new Date(data.last_seen).getTime() : null;
      setOpponentLastSeen(ts);
      if (ts && Date.now() - ts > 60_000) {
        // Opponent offline > 60s → claim win
        const { error } = await (supabase.rpc as any)("forfeit_match", {
          p_match_id: match.id,
          p_opponent: oppId,
          p_stake: 0, // TicTacToe currently has no stake table; pass 0 so payout=0 but win/loss still records
        });
        if (!error) {
          await (supabase.from("tictactoe_matches" as never) as any)
            .update({ status: "finished", winner: mySide })
            .eq("id", match.id);
          toast.success("Gegner ist offline — du gewinnst!");
        }
      }
    };
    void check();
    const id = setInterval(check, 15_000);
    return () => clearInterval(id);
  }, [match, user, opponent, mySide]);

  /* ---------------- SETTLE ON WIN ---------------- */
  useEffect(() => {
    if (!match || !user || settledRef.current) return;
    if (match.status !== "finished") return;
    if (match.winner === "draw" || !match.winner) return;
    const winnerSide = match.winner;
    const winnerId = winnerSide === "X" ? match.player_x : match.player_o;
    const loserId = winnerSide === "X" ? match.player_o : match.player_x;
    settledRef.current = true;
    void (supabase.rpc as any)("settle_match", {
      p_match_id: match.id, p_winner: winnerId, p_loser: loserId, p_stake: 0,
    }).then(() => setShowVictory(true));
  }, [match, user]);

  /* Bot logic removed — only real players play now. */


  const playMove = async (idx: number) => {
    if (!match || !user || !mySide) return;
    if (match.status !== "active") return;
    if (match.board[idx]) return;
    if (match.current_turn !== mySide) return;

    const newBoard = [...match.board];
    newBoard[idx] = mySide;
    const result = detectWin(newBoard);

    const update: Partial<Match> & { board: string[]; current_turn: "X" | "O" } = {
      board: newBoard,
      current_turn: mySide === "X" ? "O" : "X",
    };
    if (result.winner === "draw") {
      update.status = "finished";
      update.winner = "draw";
    } else if (result.winner) {
      update.status = "finished";
      update.winner = result.winner;
      update.winning_line = result.line;
    }

    playSound("click");
    // Optimistic
    setMatch({ ...match, ...update } as Match);

    const { error } = await (supabase.from("tictactoe_matches" as never) as any)
      .update(update)
      .eq("id", match.id);
    if (error) toast.error("Zug fehlgeschlagen.");
  };

  const playAgain = () => {
    setShowVictory(false);
    settledRef.current = false;
    setMatch(null);
    setOpponent(null);
    navigate("/play/tictactoe");
  };

  /* ---------------- RENDER ---------------- */

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-white/60" />
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6">
        <div>
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🚫 NICHT EINGELOGGT</h1>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">
            ← STARTSEITE
          </Link>
        </div>
      </div>
    );
  }

  // ───── Match-View ─────
  if (matchId && match) {
    const won = match.status === "finished" && match.winner === mySide;
    const lost = match.status === "finished" && match.winner && match.winner !== "draw" && match.winner !== mySide;
    const draw = match.status === "finished" && match.winner === "draw";

    return (
      <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-3xl">
        <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-8">
          <ArrowLeft className="h-4 w-4" /> Zurück
        </Link>

        {/* Players */}
        <div className="grid grid-cols-3 items-center gap-4 mb-8">
          <PlayerCard
            label="DU"
            ign={profile.minecraft_ign}
            username={profile.username}
            side={mySide}
            isTurn={!!isMyTurn}
          />
          <div className="text-center">
            <p className="font-pixel text-[10px] text-white/40 mb-1">VS</p>
            {match.status === "active" ? (
              <p className="font-pixel text-[14px] text-white text-glow-sm">
                {isMyTurn ? "Du bist dran" : `${opponent?.username ?? "Gegner"} ist dran`}
              </p>
            ) : (
              <p
                className="font-pixel text-[14px]"
                style={{
                  color: won ? "hsl(var(--game-green))" : lost ? "hsl(var(--game-red))" : "hsl(var(--game-gold))",
                  textShadow: `0 0 14px currentColor`,
                }}
              >
                {won ? "🏆 GEWONNEN" : lost ? "💀 VERLOREN" : "🤝 UNENTSCHIEDEN"}
              </p>
            )}
          </div>
          <PlayerCard
            label="GEGNER"
            ign={opponent?.minecraft_ign ?? ""}
            username={opponent?.username ?? "Gegner"}
            side={mySide === "X" ? "O" : "X"}
            isTurn={!!(match.status === "active" && !isMyTurn)}
            right
          />
        </div>

        {/* Board */}
        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          {match.board.map((cell, idx) => {
            const winning = match.winning_line?.includes(idx);
            const playable = !cell && match.status === "active" && isMyTurn;
            return (
              <button
                key={idx}
                onClick={() => playMove(idx)}
                disabled={!playable}
                className={`aspect-square rounded-2xl flex items-center justify-center transition-all glass-strong border ${
                  playable ? "border-white/30 hover:border-white/60 hover:bg-white/10 cursor-pointer" : "border-white/10 cursor-default"
                }`}
                style={{
                  boxShadow: winning ? "0 0 30px hsl(var(--game-gold) / 0.7)" : undefined,
                  background: winning ? "hsl(var(--game-gold) / 0.15)" : undefined,
                }}
              >
                {cell === "X" && <X className="h-16 w-16" style={{ color: "hsl(var(--game-cyan))", filter: "drop-shadow(0 0 12px hsl(var(--game-cyan)))" }} strokeWidth={3} />}
                {cell === "O" && <Circle className="h-14 w-14" style={{ color: "hsl(var(--game-red))", filter: "drop-shadow(0 0 12px hsl(var(--game-red)))" }} strokeWidth={3} />}
              </button>
            );
          })}
        </div>

        {match.status === "finished" && (
          <div className="mt-10 text-center">
            <button
              onClick={playAgain}
              className="font-pixel text-[10px] px-6 py-4 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.35)]"
            >
              🔁 NEUES MATCH SUCHEN
            </button>
          </div>
        )}

        {showVictory && match.status === "finished" && (
          <VictoryScreen
            won={!!won}
            draw={!!draw}
            myIgn={profile.minecraft_ign}
            oppIgn={opponent?.minecraft_ign ?? ""}
            payout={0}
            onClose={playAgain}
            closeLabel="🔁 Neues Match"
          />
        )}
      </div>
    );
  }

  // ───── Matchmaking-Lobby ─────
  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-2xl">
      <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-8">
        <ArrowLeft className="h-4 w-4" /> Zurück
      </Link>

      <div className="text-center mb-10 animate-fade-up">
        <span className="inline-block px-3 py-1 rounded-full font-pixel text-[10px] mb-3"
          style={{ background: "hsl(var(--game-cyan))", color: "#000", boxShadow: "0 0 18px hsl(var(--game-cyan) / 0.5)" }}>
          🎮 LIVE
        </span>
        <h1 className="font-pixel text-3xl md:text-4xl text-glow-sm mb-3">TICTACTOE</h1>
        <p className="text-white/65">Drei in einer Reihe. Spiele live gegen einen anderen Spieler.</p>
      </div>

      <div className="glass-strong rounded-2xl p-8 border border-white/10 text-center"
        style={{ boxShadow: "0 0 50px hsl(var(--game-cyan) / 0.18)" }}>
        {!searching ? (
          <>
            <Trophy className="h-16 w-16 mx-auto mb-4" style={{ color: "hsl(var(--game-gold))", filter: "drop-shadow(0 0 18px hsl(var(--game-gold) / 0.6))" }} />
            <h2 className="font-pixel text-lg text-white mb-3">BEREIT?</h2>
            <p className="text-white/60 mb-6 text-sm">Klick auf "Match suchen" — wir verbinden dich mit einem Gegner aus ganz Deutschland.</p>
            <button onClick={startSearch}
              className="font-pixel text-[11px] px-6 py-4 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.35)]">
              🔍 MATCH SUCHEN
            </button>
          </>
        ) : (
          <>
            <Loader2 className="h-16 w-16 mx-auto mb-4 animate-spin text-white/70" />
            <h2 className="font-pixel text-lg text-white mb-3">SUCHE GEGNER…</h2>
            <p className="text-white/60 mb-6 text-sm flex items-center justify-center gap-2">
              <Users className="h-4 w-4" /> Du bist in der Warteschlange.
            </p>
            <button onClick={cancelSearch}
              className="font-pixel text-[10px] px-5 py-3 rounded-lg border border-white/20 text-white/80 hover:bg-white/10 transition">
              ABBRECHEN
            </button>
          </>
        )}
      </div>

      <div className="mt-8 text-center text-xs text-white/40">
        💡 Tipp: Öffne diese Seite in einem zweiten Browser/Inkognito-Tab und melde dich als anderer Spieler an, um gegen dich selbst zu testen.
      </div>
    </div>
  );
}

/* ------------- Player Card ------------- */
const PlayerCard = ({
  label,
  ign,
  username,
  side,
  isTurn,
  right,
}: {
  label: string;
  ign: string;
  username: string;
  side: "X" | "O" | null;
  isTurn: boolean;
  right?: boolean;
}) => {
  const accent = side === "X" ? "hsl(var(--game-cyan))" : "hsl(var(--game-red))";
  return (
    <div className={`flex items-center gap-3 ${right ? "flex-row-reverse text-right" : ""}`}>
      <div
        className="relative h-14 w-14 rounded-lg flex items-center justify-center"
        style={{
          background: `${accent.replace(")", " / 0.15)")}`,
          boxShadow: isTurn ? `0 0 25px ${accent}` : "none",
          transition: "box-shadow 0.3s",
        }}
      >
        {ign ? (
          <img
            src={`https://mc-heads.net/avatar/${encodeURIComponent(ign)}/56`}
            alt={username}
            className="h-12 w-12 rounded-md"
            style={{ imageRendering: "pixelated" }}
          />
        ) : (
          <Loader2 className="h-6 w-6 animate-spin text-white/50" />
        )}
      </div>
      <div>
        <p className="font-pixel text-[9px] text-white/50">{label}</p>
        <p className="font-pixel text-[12px] text-white truncate max-w-[120px]">{username}</p>
        {side && (
          <span
            className="inline-block mt-1 font-pixel text-[10px] px-2 py-0.5 rounded"
            style={{ background: `${accent.replace(")", " / 0.2)")}`, color: accent }}
          >
            {side}
          </span>
        )}
      </div>
    </div>
  );
};

/* Bot AI helper removed — real players only. */

