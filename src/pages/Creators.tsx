import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Loader2, Sparkles, Users, Calendar, Trophy } from "lucide-react";

interface Creator {
  id: string;
  code: string;
  display_name: string;
  active: boolean;
  fee_share: number;
  owner_user_id: string | null;
  created_at: string;
  supporter_count: number;
  total_earned: number;
  win_count: number;
}

export default function CreatorsPage() {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data: codes } = await supabase
      .from("creator_codes")
      .select("*")
      .eq("active", true)
      .order("created_at", { ascending: false });

    const list = (codes ?? []) as Omit<
      Creator,
      "supporter_count" | "total_earned" | "win_count"
    >[];

    if (list.length === 0) {
      setCreators([]);
      setLoading(false);
      return;
    }

    // Fetch supporter counts via redemptions and earnings
    const codeIds = list.map((c) => c.id);
    const [{ data: reds }, { data: earns }] = await Promise.all([
      supabase
        .from("creator_code_redemptions")
        .select("code_id,user_id")
        .in("code_id", codeIds)
        .gt("expires_at", new Date().toISOString()),
      supabase.from("creator_earnings").select("code_id,amount").in("code_id", codeIds),
    ]);

    const supporters: Record<string, Set<string>> = {};
    (reds ?? []).forEach((r: { code_id: string; user_id: string }) => {
      supporters[r.code_id] ??= new Set();
      supporters[r.code_id].add(r.user_id);
    });

    const earned: Record<string, number> = {};
    const wins: Record<string, number> = {};
    (earns ?? []).forEach((e: { code_id: string; amount: number }) => {
      earned[e.code_id] = (earned[e.code_id] ?? 0) + Number(e.amount);
      wins[e.code_id] = (wins[e.code_id] ?? 0) + 1;
    });

    const enriched: Creator[] = list.map((c) => ({
      ...c,
      supporter_count: supporters[c.id]?.size ?? 0,
      total_earned: earned[c.id] ?? 0,
      win_count: wins[c.id] ?? 0,
    }));
    enriched.sort((a, b) => b.supporter_count - a.supporter_count || b.total_earned - a.total_earned);
    setCreators(enriched);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const ch = supabase
      .channel("creators-public")
      .on("postgres_changes", { event: "*", schema: "public", table: "creator_codes" }, () =>
        void load(),
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "creator_code_redemptions" }, () =>
        void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  const fmtDuration = (iso: string) => {
    const ms = Date.now() - new Date(iso).getTime();
    const days = Math.floor(ms / 86400000);
    if (days < 1) return "heute";
    if (days < 30) return `${days}d`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months}mo`;
    const years = Math.floor(days / 365);
    return `${years}y ${months % 12}mo`;
  };

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-5xl">
      <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Zurück
      </Link>

      <div className="text-center mb-10">
        <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-3">
          UNSERE PARTNER
        </p>
        <h1 className="font-pixel text-2xl md:text-3xl text-glow mb-3">
          ✨ WH1TE GAMES CREATORS
        </h1>
        <p className="text-white/65 max-w-xl mx-auto text-sm">
          Diese Content-Creator unterstützen WH1TE GAMES. Trage ihren Code in deinem Profil
          ein und sie bekommen 0,5 % von jedem Game-Win — bei null Kosten für dich.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-white/60" />
        </div>
      ) : creators.length === 0 ? (
        <div className="glass-strong rounded-2xl p-10 text-center text-white/55">
          <Sparkles className="h-10 w-10 mx-auto mb-3 opacity-50" />
          <p className="text-sm">Noch keine aktiven Creator. Schau bald wieder vorbei!</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {creators.map((c, idx) => (
            <CreatorCard key={c.id} creator={c} rank={idx + 1} duration={fmtDuration(c.created_at)} />
          ))}
        </div>
      )}
    </div>
  );
}

const CreatorCard = ({
  creator,
  rank,
  duration,
}: {
  creator: Creator;
  rank: number;
  duration: string;
}) => {
  // Use display_name as the IGN for the head — falls back to code
  const headName = creator.display_name.replace(/\s+/g, "").replace(/[^a-zA-Z0-9_]/g, "") || creator.code;
  const headSrc = `https://mc-heads.net/avatar/${headName}/96`;
  const trophy = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : null;

  return (
    <div
      className="glass-strong rounded-2xl p-5 relative overflow-hidden card-hover"
      style={{
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      {trophy && (
        <span className="absolute top-3 right-3 text-2xl" aria-hidden>
          {trophy}
        </span>
      )}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative">
          <img
            src={headSrc}
            alt=""
            className="h-20 w-20 rounded-xl"
            style={{
              imageRendering: "pixelated",
              boxShadow: "0 0 30px hsl(var(--game-cyan) / 0.3)",
            }}
          />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-pixel text-sm text-white truncate">{creator.display_name}</h3>
          <p
            className="font-mono text-xs mt-1"
            style={{ color: "hsl(var(--game-cyan))" }}
          >
            {creator.code}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat icon={<Calendar className="h-3 w-3" />} label="DABEI" value={duration} />
        <Stat
          icon={<Users className="h-3 w-3" />}
          label="SUPPORTER"
          value={creator.supporter_count.toString()}
        />
        <Stat
          icon={<Trophy className="h-3 w-3" />}
          label="WINS"
          value={creator.win_count.toString()}
        />
      </div>
    </div>
  );
};

const Stat = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) => (
  <div
    className="rounded-lg py-2 px-1"
    style={{ background: "rgba(255,255,255,0.04)" }}
  >
    <div className="flex items-center justify-center gap-1 text-white/45 mb-1">
      {icon}
      <span className="font-pixel text-[7px]">{label}</span>
    </div>
    <p className="font-pixel text-xs text-white">{value}</p>
  </div>
);
