import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ArrowLeft, Loader2, Plus, Users, Trash2, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound";
import { useWallet } from "@/hooks/useWallet";
import { formatUsd, PLATFORM_FEE_PCT } from "@/lib/money";
import { PreMatchAnimation, GameTheme } from "@/components/PreMatchAnimation";

type GameKey = "pixel" | "connect4" | "build" | "memory" | "replika" | "bomb" | "tictactoe";

const GAME_TITLES: Record<string, string> = {
  tictactoe: "TicTacToe",
  pixel: "Pixel-Game",
  connect4: "Vier Gewinnt",
  build: "Build-Game",
  memory: "Memory",
  replika: "Replika",
  bomb: "Bomben-Spiel",
};

const GAME_COLORS: Record<string, string> = {
  tictactoe: "var(--game-cyan)",
  pixel: "var(--game-purple)",
  connect4: "var(--game-gold)",
  build: "var(--game-green)",
  memory: "var(--game-blue)",
  replika: "var(--game-pink)",
  bomb: "var(--game-red)",
};

interface Lobby {
  id: string;
  game: string;
  host_id: string;
  title: string;
  stake: number;
  status: string;
  max_players: number;
  created_at: string;
  match_id: string | null;
}

interface PlayerRow {
  id: string;
  lobby_id: string;
  user_id: string;
  ready: boolean;
  slot: number;
}

interface ProfileRow {
  id: string;
  username: string;
  minecraft_ign: string;
}

// All games now use the same matchmaking-with-lobbies flow as Replika.
const PLAYABLE: GameKey[] = ["tictactoe", "pixel", "connect4", "build", "memory", "replika", "bomb"];

export default function LobbiesPage() {
  const { game } = useParams<{ game: string }>();
  const gameKey = (game ?? "") as GameKey;
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { balance } = useWallet();

  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [players, setPlayers] = useState<Record<string, PlayerRow[]>>({});
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({});
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [stake, setStake] = useState(10);
  const [creating, setCreating] = useState(false);
  const [preMatchFor, setPreMatchFor] = useState<string | null>(null);

  const color = `hsl(${GAME_COLORS[gameKey] ?? "var(--game-cyan)"})`;
  const title = GAME_TITLES[gameKey] ?? "Lobbies";
  const isPlayable = PLAYABLE.includes(gameKey);

  const loadAll = async () => {
    const { data: lobs } = await supabase
      .from("game_lobbies")
      .select("*")
      .eq("game", gameKey)
      .in("status", ["waiting", "active"])
      .order("created_at", { ascending: false });
    const lobbyList = (lobs ?? []) as Lobby[];
    setLobbies(lobbyList);

    if (lobbyList.length === 0) {
      setPlayers({});
      setLoading(false);
      return;
    }

    const lobbyIds = lobbyList.map((l) => l.id);
    const { data: pls } = await supabase
      .from("lobby_players")
      .select("*")
      .in("lobby_id", lobbyIds);
    const grouped: Record<string, PlayerRow[]> = {};
    (pls ?? []).forEach((p: PlayerRow) => {
      grouped[p.lobby_id] ??= [];
      grouped[p.lobby_id].push(p);
    });
    setPlayers(grouped);

    const userIds = Array.from(
      new Set([...lobbyList.map((l) => l.host_id), ...(pls ?? []).map((p: PlayerRow) => p.user_id)]),
    );
    const { data: profs } = await supabase
      .from("profiles")
      .select("id,username,minecraft_ign")
      .in("id", userIds);
    const pmap: Record<string, ProfileRow> = {};
    (profs ?? []).forEach((p: ProfileRow) => (pmap[p.id] = p));
    setProfiles(pmap);

    setLoading(false);
  };

  useEffect(() => {
    if (!gameKey) return;
    void loadAll();
    const ch = supabase
      .channel(`lobbies-${gameKey}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "game_lobbies", filter: `game=eq.${gameKey}` },
        () => void loadAll(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lobby_players" },
        () => void loadAll(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameKey]);

  // Auto-redirect host/player to game page when lobby goes active.
  // First show the per-game pre-match animation, THEN navigate.
  useEffect(() => {
    if (!user) return;
    const myLobby = lobbies.find((l) => {
      if (l.status !== "active") return false;
      const ps = players[l.id] ?? [];
      return l.host_id === user.id || ps.some((p) => p.user_id === user.id);
    });
    if (myLobby && !preMatchFor) {
      setPreMatchFor(myLobby.id);
    }
  }, [lobbies, players, user, navigate, gameKey, preMatchFor]);

  const createLobby = async () => {
    if (!user || !profile) return;
    if (stake < 1) {
      toast.error("Mindesteinsatz: $1");
      return;
    }
    if (balance < stake) {
      toast.error(`Wallet zu klein: du hast nur ${formatUsd(balance)}.`);
      return;
    }
    setCreating(true);
    const { data, error } = await supabase
      .from("game_lobbies")
      .insert({
        game: gameKey,
        host_id: user.id,
        title: `${profile.minecraft_ign}'s Match`,
        stake,
        status: "waiting",
        max_players: 2,
      })
      .select()
      .single();
    if (error || !data) {
      setCreating(false);
      toast.error("Lobby konnte nicht erstellt werden.");
      return;
    }
    // Auto-join host as slot 0
    await supabase.from("lobby_players").insert({
      lobby_id: data.id,
      user_id: user.id,
      slot: 0,
      ready: false,
    });
    setCreating(false);
    setShowCreate(false);
    playSound("open");
    toast.success("Lobby erstellt!");
  };

  const joinLobby = async (lobby: Lobby) => {
    if (!user) return;
    const existing = players[lobby.id] ?? [];
    if (existing.some((p) => p.user_id === user.id)) {
      toast.info("Du bist bereits in dieser Lobby.");
      return;
    }
    if (existing.length >= lobby.max_players) {
      toast.error("Lobby ist voll.");
      return;
    }
    const { error } = await supabase.from("lobby_players").insert({
      lobby_id: lobby.id,
      user_id: user.id,
      slot: existing.length,
      ready: false,
    });
    if (error) {
      toast.error("Beitritt fehlgeschlagen.");
      return;
    }
    playSound("click");
  };

  const toggleReady = async (lobby: Lobby) => {
    if (!user) return;
    const me = (players[lobby.id] ?? []).find((p) => p.user_id === user.id);
    if (!me) return;
    await supabase
      .from("lobby_players")
      .update({ ready: !me.ready })
      .eq("id", me.id);

    // Check if everyone ready & full → start match
    const ps = players[lobby.id] ?? [];
    const newReady = ps.map((p) => (p.id === me.id ? { ...p, ready: !me.ready } : p));
    const allReady = newReady.length === lobby.max_players && newReady.every((p) => p.ready);
    if (allReady && lobby.host_id === user.id) {
      await startMatch(lobby);
    } else if (allReady) {
      // any player can also trigger start (server-side state machine would be cleaner)
      await startMatch(lobby);
    }
  };

  const startMatch = async (lobby: Lobby) => {
    // Create initial game_state and flip lobby to active
    const ps = players[lobby.id] ?? [];
    if (ps.length < 2) return;

    if (gameKey === "tictactoe") {
      // TicTacToe lives in its own table — create a match and pin its id on the lobby
      const xId = ps[0].user_id;
      const oId = ps[1].user_id;
      const { data: m, error: mErr } = await (supabase.from("tictactoe_matches" as never) as any)
        .insert({
          player_x: xId,
          player_o: oId,
          board: ["", "", "", "", "", "", "", "", ""],
          current_turn: "X",
          status: "active",
        })
        .select()
        .maybeSingle();
      if (mErr || !m) {
        toast.error("Match konnte nicht erstellt werden.");
        return;
      }
      await supabase.from("game_lobbies").update({ status: "active", match_id: m.id }).eq("id", lobby.id);
      playSound("open");
      return;
    }

    // Initial state per game (replika needs a pattern)
    const state =
      gameKey === "replika"
        ? {
            round: 1,
            phase: "show",
            pattern: makeReplikaPattern(5),
            timeLimit: 30,
            submissions: {} as Record<string, number[]>,
            scores: Object.fromEntries(ps.map((p) => [p.user_id, 0])) as Record<string, number>,
          }
        : {};

    const { error: gsErr } = await supabase
      .from("game_states")
      .insert({
        lobby_id: lobby.id,
        game: gameKey,
        status: "active",
        current_turn: ps[0].user_id,
        state,
      });
    if (gsErr) {
      // Maybe already started — ignore
    }
    await supabase.from("game_lobbies").update({ status: "active" }).eq("id", lobby.id);
    playSound("open");
  };

  const leaveLobby = async (lobby: Lobby) => {
    if (!user) return;
    if (lobby.host_id === user.id) {
      // Host leaves → delete lobby
      await supabase.from("game_lobbies").delete().eq("id", lobby.id);
      toast.info("Lobby gelöscht.");
    } else {
      await supabase.from("lobby_players").delete().eq("lobby_id", lobby.id).eq("user_id", user.id);
    }
  };

  const deleteLobby = async (lobby: Lobby) => {
    if (!user || lobby.host_id !== user.id) return;
    await supabase.from("game_lobbies").delete().eq("id", lobby.id);
    toast.info("Lobby gelöscht.");
  };

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6">
        <div>
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🔑 ANMELDUNG ERFORDERLICH</h1>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">
            ← STARTSEITE
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-5xl">
      <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Zurück
      </Link>

      <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
        <div>
          <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-2">LOBBIES</p>
          <h1
            className="font-pixel text-2xl md:text-3xl"
            style={{ color: "white", textShadow: `0 0 20px ${color}` }}
          >
            {title.toUpperCase()}
          </h1>
        </div>

        {!isPlayable ? (
          <span
            className="font-pixel text-[10px] px-3 py-2 rounded-full"
            style={{ background: "rgba(255,255,255,0.06)", color: "white" }}
          >
            🔜 BALD VERFÜGBAR
          </span>
        ) : (
          <button
            onClick={() => setShowCreate(true)}
            className="font-pixel text-[10px] px-5 py-3 rounded-lg flex items-center gap-2 transition"
            style={{
              background: color,
              color: "#000",
              boxShadow: `0 0 22px ${color}`,
            }}
          >
            <Plus className="h-4 w-4" /> NEUE LOBBY
          </button>
        )}
      </div>

      {!isPlayable && (
        <div className="glass-strong rounded-2xl p-8 text-center text-white/65">
          <p className="text-sm mb-2">Dieses Spiel ist noch in Entwicklung.</p>
          <p className="text-[11px] text-white/40">
            Aktuell spielbar: <b>TicTacToe</b>, <b>Replika</b>.
          </p>
        </div>
      )}

      {isPlayable && (
        <>
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-white/60" />
            </div>
          ) : lobbies.length === 0 ? (
            <div className="glass-strong rounded-2xl p-10 text-center text-white/55">
              <Trophy className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="text-sm mb-4">Noch keine offenen Lobbies.</p>
              <button
                onClick={() => setShowCreate(true)}
                className="font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black"
              >
                ERSTELL DIE ERSTE
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {lobbies.map((l) => (
                <LobbyCard
                  key={l.id}
                  lobby={l}
                  players={players[l.id] ?? []}
                  profiles={profiles}
                  meId={user.id}
                  color={color}
                  onJoin={() => joinLobby(l)}
                  onReady={() => toggleReady(l)}
                  onLeave={() => leaveLobby(l)}
                  onDelete={() => deleteLobby(l)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {showCreate && (
        <CreateLobbyModal
          stake={stake}
          setStake={setStake}
          color={color}
          creating={creating}
          balance={balance}
          onCreate={createLobby}
          onClose={() => setShowCreate(false)}
        />
      )}

      {preMatchFor && (
        <PreMatchAnimation
          theme={gameKey as GameTheme}
          onDone={() => {
            const lob = lobbies.find((l) => l.id === preMatchFor);
            if (gameKey === "replika") {
              navigate(`/play/replika/${preMatchFor}`);
            } else if (gameKey === "tictactoe") {
              if (lob?.match_id) navigate(`/play/tictactoe/${lob.match_id}`);
              else navigate(`/play/tictactoe`);
            } else {
              // Generic PlayGame page handles connect4, memory, pixel, build, bomb
              navigate(`/play/${gameKey}/${preMatchFor}`);
            }
          }}
        />
      )}
    </div>
  );
}

const LobbyCard = ({
  lobby,
  players,
  profiles,
  meId,
  color,
  onJoin,
  onReady,
  onLeave,
  onDelete,
}: {
  lobby: Lobby;
  players: PlayerRow[];
  profiles: Record<string, ProfileRow>;
  meId: string;
  color: string;
  onJoin: () => void;
  onReady: () => void;
  onLeave: () => void;
  onDelete: () => void;
}) => {
  const me = players.find((p) => p.user_id === meId);
  const isHost = lobby.host_id === meId;
  const isFull = players.length >= lobby.max_players;
  const allReady = players.length === lobby.max_players && players.every((p) => p.ready);
  // 4-char lobby code derived from id (no migration required, stable per lobby)
  const lobbyCode = lobby.id.replace(/-/g, "").slice(0, 4).toUpperCase();

  return (
    <div
      className="glass-strong rounded-2xl p-5"
      style={{ border: `1px solid ${color}33` }}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-pixel text-sm text-white">{lobby.title}</h3>
            <span
              className="font-pixel text-[9px] px-2 py-1 rounded"
              style={{
                background: `${color}22`,
                color,
                border: `1px solid ${color}55`,
                letterSpacing: 1,
              }}
              title="Lobby-Code"
            >
              #{lobbyCode}
            </span>
          </div>
          <p className="text-xs text-white/55 mt-1">
            Einsatz: <b style={{ color }}>{formatUsd(lobby.stake)}</b>
            <span className="text-white/40 ml-2">· Pot {formatUsd(lobby.stake * 2)}</span>
          </p>
        </div>
        {isHost && (
          <button
            onClick={onDelete}
            className="text-white/40 hover:text-game-red transition"
            aria-label="Löschen"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="space-y-2 mb-4">
        {Array.from({ length: lobby.max_players }).map((_, idx) => {
          const p = players[idx];
          const prof = p ? profiles[p.user_id] : null;
          return (
            <div
              key={idx}
              className="flex items-center gap-3 px-3 py-2 rounded-lg"
              style={{ background: "rgba(255,255,255,0.04)" }}
            >
              {p && prof ? (
                <>
                  <img
                    src={`https://mc-heads.net/avatar/${prof.minecraft_ign}/32`}
                    alt=""
                    className="h-7 w-7 rounded"
                    style={{ imageRendering: "pixelated" }}
                  />
                  <span className="text-sm text-white flex-1 truncate">
                    {prof.username}
                    {p.user_id === lobby.host_id && (
                      <span className="ml-1 text-[9px] font-pixel text-game-gold">HOST</span>
                    )}
                  </span>
                  {p.ready && (
                    <span
                      className="font-pixel text-[8px] px-2 py-1 rounded"
                      style={{
                        background: "hsl(var(--game-green) / 0.2)",
                        color: "hsl(var(--game-green))",
                      }}
                    >
                      ✓ READY
                    </span>
                  )}
                </>
              ) : (
                <>
                  <div className="h-7 w-7 rounded bg-white/5" />
                  <span className="text-sm text-white/35 italic">Warte auf Spieler…</span>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        {!me && !isFull && (
          <button
            onClick={onJoin}
            className="flex-1 font-pixel text-[10px] px-3 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition"
          >
            <Users className="h-3 w-3 inline mr-1" /> BEITRETEN
          </button>
        )}
        {me && (
          <>
            <button
              onClick={onReady}
              className="flex-1 font-pixel text-[10px] px-3 py-3 rounded-lg transition"
              style={{
                background: me.ready ? "rgba(255,255,255,0.1)" : color,
                color: me.ready ? "white" : "#000",
                boxShadow: me.ready ? "none" : `0 0 16px ${color}`,
              }}
            >
              {me.ready ? "✗ NICHT BEREIT" : "✓ BEREIT"}
            </button>
            {!isHost && (
              <button
                onClick={onLeave}
                className="font-pixel text-[10px] px-3 py-3 rounded-lg border border-white/20 text-white/80 hover:bg-white/10 transition"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </>
        )}
      </div>

      {allReady && (
        <p
          className="text-[10px] font-pixel text-center mt-3 animate-pulse"
          style={{ color }}
        >
          ⚡ ALLE BEREIT — SPIEL STARTET!
        </p>
      )}
    </div>
  );
};

const CreateLobbyModal = ({
  stake,
  setStake,
  color,
  creating,
  balance,
  onCreate,
  onClose,
}: {
  stake: number;
  setStake: (n: number) => void;
  color: string;
  creating: boolean;
  balance: number;
  onCreate: () => void;
  onClose: () => void;
}) => {
  const presets = [1, 5, 10, 25, 100, 500, 1000, 10000];
  const fee = +(stake * (PLATFORM_FEE_PCT / 100)).toFixed(2);
  const winnerNet = +(stake * 2 - fee).toFixed(2);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" style={{ backdropFilter: "blur(20px)" }} onClick={onClose} />
      <div
        className="relative animate-modal-in glass-strong rounded-2xl max-w-md w-full p-6"
        style={{ boxShadow: `0 0 60px ${color}55` }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 className="font-pixel text-base mb-2 text-glow-sm">NEUE LOBBY</h2>
        <p className="text-[11px] text-white/55 mb-5">
          Wallet: <b className="text-game-green">{formatUsd(balance)}</b>
        </p>

        <label className="block text-[10px] font-pixel text-white/55 mb-2">EINSATZ ($)</label>
        <div className="relative mb-3">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-pixel text-white/55">$</span>
          <input
            type="number"
            min={1}
            step="any"
            value={stake}
            onChange={(e) => setStake(Math.max(0, Number(e.target.value)))}
            className="w-full font-pixel text-[14px] text-right pl-8 pr-3 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none focus:bg-white/10 transition"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 mb-4">
          {presets.map((p) => (
            <button
              key={p}
              onClick={() => setStake(p)}
              className="font-pixel text-[9px] px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/15 text-white/75 transition"
            >
              ${p.toLocaleString("en-US")}
            </button>
          ))}
        </div>

        <div className="rounded-lg bg-white/5 border border-white/10 p-3 mb-5 text-[11px] space-y-1">
          <div className="flex justify-between"><span className="text-white/55">Pot (beide Spieler)</span><span className="text-white">{formatUsd(stake * 2)}</span></div>
          <div className="flex justify-between"><span className="text-white/55">Plattform-Gebühr ({PLATFORM_FEE_PCT}%)</span><span className="text-white/70">{formatUsd(fee)}</span></div>
          <div className="flex justify-between font-pixel text-[11px]" style={{ color }}>
            <span>Gewinner erhält</span><span>{formatUsd(winnerNet)}</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onCreate}
            disabled={creating || stake < 1 || balance < stake}
            className="flex-1 font-pixel text-[10px] px-4 py-3 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: color, color: "#000", boxShadow: `0 0 22px ${color}` }}
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : "ERSTELLEN"}
          </button>
          <button
            onClick={onClose}
            className="font-pixel text-[10px] px-4 py-3 rounded-lg border border-white/20 text-white/80 hover:bg-white/10 transition"
          >
            ABBRECHEN
          </button>
        </div>
      </div>
    </div>
  );
};

// Helper: 5x5 replika pattern with N filled cells
function makeReplikaPattern(n: number): number[] {
  const cells = Array.from({ length: 25 }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < n && cells.length > 0; i++) {
    const idx = Math.floor(Math.random() * cells.length);
    out.push(cells.splice(idx, 1)[0]);
  }
  return out.sort((a, b) => a - b);
}
