import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useWallet } from "@/hooks/useWallet";
import {
  ArrowLeft, Loader2, Wallet, Trophy, Skull, TrendingUp, Gamepad2,
} from "lucide-react";
import {
  ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid,
  BarChart, Bar, Cell,
} from "recharts";
import { CreatorCodeBox } from "@/components/CreatorCodeBox";
import { WalletPanel } from "@/components/wallet/WalletPanel";


export default function DashboardPage() {
  const { user, profile, loading } = useAuth();
  const { balance } = useWallet();

  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [history, setHistory] = useState<{ d: string; wins: number; losses: number }[]>([]);

  // Heartbeat presence
  useEffect(() => {
    if (!user) return;
    const ping = () => {
      void supabase
        .from("online_presence")
        .upsert({ user_id: user.id, last_seen: new Date().toISOString() }, { onConflict: "user_id" });
    };
    ping();
    const id = setInterval(ping, 25000);
    return () => clearInterval(id);
  }, [user]);

  // Load wins/losses + history from game_lobbies (winner_id) for last 7 days
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data: lobs } = await supabase
        .from("game_lobbies")
        .select("winner_id, host_id, created_at, status")
        .eq("status", "finished")
        .gte("created_at", since);

      const myLobs = (lobs ?? []).filter(
        (l: { winner_id: string | null; host_id: string }) =>
          l.winner_id === user.id || l.host_id === user.id,
      );

      const w = myLobs.filter((l) => l.winner_id === user.id).length;
      const lo = myLobs.length - w;
      setWins(w);
      setLosses(lo);

      // Bucket by day
      const buckets: Record<string, { wins: number; losses: number }> = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = d.toLocaleDateString("de-DE", { weekday: "short" });
        buckets[key] = { wins: 0, losses: 0 };
      }
      myLobs.forEach((l: { winner_id: string | null; created_at: string }) => {
        const key = new Date(l.created_at).toLocaleDateString("de-DE", { weekday: "short" });
        if (!buckets[key]) buckets[key] = { wins: 0, losses: 0 };
        if (l.winner_id === user.id) buckets[key].wins += 1;
        else buckets[key].losses += 1;
      });
      setHistory(Object.entries(buckets).map(([d, v]) => ({ d, ...v })));
    };
    void load();
    const id = setInterval(load, 15_000);
    return () => clearInterval(id);
  }, [user]);

  // (Wallet-Verlauf wird im WalletPanel selbst geladen — kein separater Effect hier nötig.)

  const totalGames = wins + losses;
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  if (loading) {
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
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🔒 LOGIN ERFORDERLICH</h1>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">← STARTSEITE</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-6xl">
      <div className="flex items-center justify-between mb-8">
        <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" /> Zurück
        </Link>
        <Link to="/leaderboard" className="font-pixel text-[10px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition">
          🏆 LEADERBOARD
        </Link>
      </div>

      {/* HERO PROFILE */}
      <div className="glass-strong rounded-2xl p-6 sm:p-8 border border-white/10 mb-8 animate-fade-up"
        style={{ boxShadow: "0 0 40px hsl(var(--game-cyan) / 0.15)" }}>
        <div className="flex items-center gap-5 flex-wrap">
          <div className="relative">
            <img
              src={`https://mc-heads.net/avatar/${profile.minecraft_ign}/120`}
              alt={profile.username}
              className="h-24 w-24 rounded-xl ring-2 ring-white/20"
              style={{
                imageRendering: "pixelated",
                boxShadow: "0 0 30px hsl(var(--game-cyan) / 0.5)",
              }}
            />
            <span className="absolute -bottom-2 -right-2 h-6 w-6 rounded-full bg-game-green flex items-center justify-center"
              style={{ boxShadow: "0 0 12px hsl(var(--game-green))" }}>
              <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
            </span>
          </div>
          <div className="flex-1 min-w-[200px]">
            <p className="font-pixel text-[9px] text-white/45 mb-1">DEIN PROFIL</p>
            <h1 className="font-pixel text-xl sm:text-2xl text-white text-glow-sm">{profile.username}</h1>
            <p className="text-sm text-white/50 mt-1">IGN: <span className="text-white/80">{profile.minecraft_ign}</span></p>
          </div>
          <div className="text-right">
            <p className="font-pixel text-[9px] text-white/45 mb-1">WIN-RATE</p>
            <p className="font-pixel text-3xl text-glow-sm" style={{ color: "hsl(var(--game-gold))" }}>{winRate}%</p>
          </div>
        </div>
      </div>

      {/* WALLET + STATS */}
      <div className="grid lg:grid-cols-2 gap-5 mb-8 items-start">
        <WalletPanel balance={balance} ign={profile.minecraft_ign} userId={user.id} />
        <StatsCard wins={wins} losses={losses} totalGames={totalGames} />
      </div>

      {/* WIN/LOSS CHART */}
      <div className="glass-strong rounded-2xl p-6 border border-white/10 mb-8 animate-fade-up"
        style={{ boxShadow: "0 0 30px hsl(var(--game-purple) / 0.15)" }}>
        <h3 className="font-pixel text-[12px] text-white mb-4 flex items-center gap-2">
          <TrendingUp className="h-4 w-4" /> WINS / LOSSES — LETZTE 7 TAGE
        </h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={history}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey="d" stroke="rgba(255,255,255,0.45)" fontSize={11} />
            <YAxis stroke="rgba(255,255,255,0.45)" fontSize={11} allowDecimals={false} />
            <Tooltip contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }} />
            <Bar dataKey="wins" fill="hsl(152 100% 50%)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="losses" fill="hsl(0 100% 63%)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Wallet-Verlauf wird im WalletPanel oben angezeigt. */}

      {/* CREATOR CODE — supporters can still pick a creator from their dashboard */}
      <div className="animate-fade-up">
        <CreatorCodeBox />
      </div>
    </div>
  );
}

/* WalletPanel lebt jetzt in src/components/wallet/WalletPanel.tsx */

/* ───────── Wins/losses card ───────── */
const StatsCard = ({ wins, losses, totalGames }: { wins: number; losses: number; totalGames: number }) => {
  const pct = totalGames > 0 ? (wins / totalGames) * 100 : 0;
  const data = [
    { name: "WINS", value: wins, color: "hsl(152 100% 50%)" },
    { name: "LOSSES", value: losses, color: "hsl(0 100% 63%)" },
  ];
  return (
    <div className="glass-strong rounded-2xl p-6 border border-white/10 animate-fade-up"
      style={{ boxShadow: "0 0 30px hsl(var(--game-cyan) / 0.18)" }}>
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <Gamepad2 className="h-5 w-5" style={{ color: "hsl(var(--game-cyan))" }} />
          <h3 className="font-pixel text-[12px] text-white">DEINE BILANZ</h3>
        </div>
        <span className="font-pixel text-[9px] text-white/40">{totalGames} GAMES</span>
      </div>
      <div className="grid grid-cols-2 gap-3 mb-5">
        <Pill icon={<Trophy className="h-4 w-4" />} label="WINS" value={wins} color="hsl(152 100% 50%)" />
        <Pill icon={<Skull className="h-4 w-4" />} label="LOSSES" value={losses} color="hsl(0 100% 63%)" />
      </div>

      {/* Progress bar */}
      <div className="h-3 rounded-full bg-white/5 overflow-hidden flex">
        <div className="h-full transition-all duration-700" style={{ width: `${pct}%`, background: "linear-gradient(90deg, hsl(152 100% 40%), hsl(152 100% 60%))", boxShadow: "0 0 12px hsl(152 100% 50% / 0.5)" }} />
        <div className="h-full transition-all duration-700" style={{ width: `${100 - pct}%`, background: "linear-gradient(90deg, hsl(0 100% 50%), hsl(0 100% 70%))" }} />
      </div>
      <div className="flex justify-between text-[10px] mt-2">
        <span style={{ color: "hsl(152 100% 60%)" }}>{Math.round(pct)}%</span>
        <span style={{ color: "hsl(0 100% 70%)" }}>{Math.round(100 - pct)}%</span>
      </div>

      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={data} layout="vertical" margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" stroke="rgba(255,255,255,0.5)" fontSize={10} width={60} />
          <Tooltip contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} isAnimationActive>
            {data.map((d, i) => <Cell key={i} fill={d.color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

const Pill = ({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) => (
  <div className="rounded-lg p-3 border" style={{ background: `${color.replace(")", " / 0.1)")}`, borderColor: `${color.replace(")", " / 0.3)")}` }}>
    <div className="flex items-center gap-1.5 text-[9px] font-pixel mb-1" style={{ color }}>
      {icon} {label}
    </div>
    <p className="font-pixel text-2xl" style={{ color, textShadow: `0 0 12px ${color}` }}>{value}</p>
  </div>
);