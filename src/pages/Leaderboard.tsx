import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Loader2, Trophy, Skull, Crown, Coins } from "lucide-react";
import { formatUsd } from "@/lib/money";

interface PlayerRow {
  id: string;
  username: string;
  minecraft_ign: string;
  avatar_url: string | null;
  wins: number;
  losses: number;
  total_won: number;
  total_lost: number;
  wallet_usd: number;
}
interface CreatorRow {
  id: string;
  code: string;
  display_name: string;
  total_earnings: number;
  active_supporters: number;
  total_wins: number;
}

type Tab = "winners" | "losers" | "creators";

export default function LeaderboardPage() {
  const [tab, setTab] = useState<Tab>("winners");
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [creators, setCreators] = useState<CreatorRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [{ data: pl }, { data: cr }] = await Promise.all([
        (supabase.from("player_leaderboard" as never) as any).select("*").limit(100),
        (supabase.from("creator_leaderboard" as never) as any).select("*").limit(50),
      ]);
      setPlayers((pl ?? []) as PlayerRow[]);
      setCreators((cr ?? []) as CreatorRow[]);
      setLoading(false);
    };
    void load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, []);

  // Sortierungen
  const winners = [...players].sort((a, b) => b.wins - a.wins || b.total_won - a.total_won).filter(p => p.wins > 0 || tab === "winners");
  const losers = [...players].sort((a, b) => b.losses - a.losses || b.total_lost - a.total_lost).filter(p => p.losses > 0 || tab === "losers");

  const list = tab === "winners" ? winners : tab === "losers" ? losers : [];
  const top3 = list.slice(0, 3);
  const rest = list.slice(3);

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-5xl">
      <div className="flex items-center justify-between mb-8">
        <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" /> Zurück
        </Link>
        <Link to="/dashboard" className="font-pixel text-[10px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition">
          📊 DASHBOARD
        </Link>
      </div>

      <div className="text-center mb-8 animate-fade-up">
        <Trophy className="h-10 w-10 mx-auto mb-3" style={{ color: "hsl(var(--game-gold))" }} />
        <h1 className="font-pixel text-2xl md:text-3xl text-glow-sm mb-2">LEADERBOARD</h1>
        <p className="text-white/60">Best Winner · Best Loser · Top Creator</p>
      </div>

      {/* Tabs */}
      <div className="flex justify-center gap-2 mb-10 flex-wrap">
        <TabBtn active={tab === "winners"} onClick={() => setTab("winners")} label="🏆 BEST WINNERS" />
        <TabBtn active={tab === "losers"} onClick={() => setTab("losers")} label="💀 BEST LOSERS" />
        <TabBtn active={tab === "creators"} onClick={() => setTab("creators")} label="🎬 CREATORS" />
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-white/60" /></div>
      ) : tab === "creators" ? (
        <CreatorList rows={creators} />
      ) : list.length === 0 ? (
        <p className="text-center text-white/40 py-16">Noch keine Daten — spielt ein paar Matches!</p>
      ) : (
        <>
          {/* Podest Top 3 */}
          {top3.length > 0 && <Podium top={top3} mode={tab} />}
          {rest.length > 0 && (
            <div className="space-y-3 mt-10">
              {rest.map((p, i) => (
                <PlayerRow key={p.id} row={p} rank={i + 4} mode={tab} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const TabBtn = ({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) => (
  <button
    onClick={onClick}
    className={`font-pixel text-[10px] px-4 py-3 rounded-xl transition-all ${
      active
        ? "bg-white text-black shadow-[0_0_22px_rgba(255,255,255,0.4)]"
        : "glass text-white/70 hover:text-white hover:bg-white/10"
    }`}
  >
    {label}
  </button>
);

const PODIUM_COLORS = ["game-gold", "game-cyan", "game-purple"];
const PODIUM_HEIGHTS = ["h-44", "h-32", "h-24"];
const PODIUM_ORDER = [1, 0, 2]; // visual: silver, gold, bronze

const Podium = ({ top, mode }: { top: PlayerRow[]; mode: "winners" | "losers" }) => {
  return (
    <div className="grid grid-cols-3 gap-3 sm:gap-6 items-end max-w-3xl mx-auto animate-fade-up">
      {PODIUM_ORDER.map((idx) => {
        const p = top[idx];
        if (!p) return <div key={idx} />;
        const color = `hsl(var(--${PODIUM_COLORS[idx]}))`;
        const rank = idx + 1;
        const value = mode === "winners" ? p.wins : p.losses;
        const money = mode === "winners" ? p.total_won : p.total_lost;
        return (
          <div key={p.id} className="flex flex-col items-center text-center">
            <div className="relative mb-3">
              {rank === 1 && (
                <Crown
                  className="absolute -top-7 left-1/2 -translate-x-1/2 h-8 w-8 animate-bounce"
                  style={{ color, filter: `drop-shadow(0 0 12px ${color})` }}
                />
              )}
              <img
                src={p.avatar_url ?? `https://mc-heads.net/avatar/${encodeURIComponent(p.minecraft_ign || p.username)}/96`}
                alt={p.username}
                className="h-20 w-20 rounded-xl"
                style={{
                  imageRendering: "pixelated",
                  border: `2px solid ${color}`,
                  boxShadow: `0 0 22px ${color}`,
                }}
              />
            </div>
            <p className="font-pixel text-[11px] text-white truncate max-w-[120px]">{p.username}</p>
            <p className="text-[10px] text-white/50 mb-3">
              {value} {mode === "winners" ? "Wins" : "Losses"}
            </p>
            <div
              className={`${PODIUM_HEIGHTS[idx]} w-full rounded-t-xl flex items-start justify-center pt-2 font-pixel text-2xl`}
              style={{
                background: `linear-gradient(180deg, ${color} 0%, ${color.replace(")", " / 0.4)")} 100%)`,
                color: "#000",
                boxShadow: `0 0 30px ${color}, inset 0 -8px 20px rgba(0,0,0,0.25)`,
              }}
            >
              #{rank}
            </div>
            <p className="text-[10px] text-white/55 mt-2 flex items-center gap-1 justify-center">
              <Coins className="h-3 w-3" /> {formatUsd(money)}
            </p>
          </div>
        );
      })}
    </div>
  );
};

const PlayerRow = ({ row, rank, mode }: { row: PlayerRow; rank: number; mode: "winners" | "losers" }) => {
  const value = mode === "winners" ? row.wins : row.losses;
  const money = mode === "winners" ? row.total_won : row.total_lost;
  const Icon = mode === "winners" ? Trophy : Skull;
  return (
    <div className="glass-strong rounded-xl p-4 border border-white/10 flex items-center gap-4 animate-fade-up">
      <div className="font-pixel text-lg w-10 text-center text-white/60">#{rank}</div>
      <img
        src={row.avatar_url ?? `https://mc-heads.net/avatar/${encodeURIComponent(row.minecraft_ign || row.username)}/40`}
        alt=""
        className="h-9 w-9 rounded-md"
        style={{ imageRendering: "pixelated" }}
      />
      <div className="flex-1 min-w-0">
        <p className="font-pixel text-[12px] text-white truncate">{row.username}</p>
        <p className="text-[10px] text-white/40">{row.minecraft_ign}</p>
      </div>
      <div className="text-right">
        <p className="font-pixel text-sm text-white flex items-center gap-1 justify-end">
          <Icon className="h-4 w-4" /> {value}
        </p>
        <p className="text-[10px] text-white/55">{formatUsd(money)}</p>
      </div>
    </div>
  );
};

const CreatorList = ({ rows }: { rows: CreatorRow[] }) => {
  if (rows.length === 0) return <p className="text-center text-white/40 py-16">Noch keine Creator-Daten verfügbar.</p>;
  return (
    <div className="space-y-3">
      {rows.map((r, i) => {
        const isTop = i < 3;
        const colorVar = ["game-gold", "game-cyan", "game-purple"][i] ?? "white";
        const color = isTop ? `hsl(var(--${colorVar}))` : "rgba(255,255,255,0.5)";
        return (
          <div key={r.id} className="glass-strong rounded-xl p-5 border border-white/10 flex items-center gap-5 animate-fade-up"
            style={{ boxShadow: isTop ? `0 0 30px ${color.replace(")", " / 0.25)")}` : undefined }}>
            <div className="font-pixel text-2xl w-12 text-center" style={{ color }}>#{i + 1}</div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <code className="font-pixel text-[12px] text-game-cyan">{r.code}</code>
                <span className="text-[10px] text-white/40">→</span>
                <span className="text-white font-pixel text-[12px]">{r.display_name}</span>
              </div>
              <div className="flex items-center gap-4 mt-2 text-[11px] text-white/55">
                <span>👥 {r.active_supporters} Supporter</span>
                <span>🏆 {r.total_wins} Wins</span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-white/40 font-pixel">EARNINGS</p>
              <p className="font-pixel text-lg text-white flex items-center gap-1 justify-end">
                <Coins className="h-4 w-4" style={{ color: "hsl(var(--game-gold))" }} />
                {Number(r.total_earnings).toFixed(2)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
