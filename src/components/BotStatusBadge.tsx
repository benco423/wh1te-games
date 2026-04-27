import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Live MC-Bot status pill — listens to public.bot_status (realtime). */
export const BotStatusBadge = () => {
  const [online, setOnline] = useState(false);
  const [lastSeen, setLastSeen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const { data } = await supabase
        .from("bot_status" as never)
        .select("online,last_seen")
        .eq("id", 1)
        .maybeSingle();
      if (!alive || !data) return;
      const d = data as { online: boolean; last_seen: string };
      // Consider stale if >90s
      const stale = Date.now() - new Date(d.last_seen).getTime() > 90_000;
      setOnline(!!d.online && !stale);
      setLastSeen(d.last_seen);
    };
    void refresh();
    const ch = supabase
      .channel("bot-status")
      .on("postgres_changes",
        { event: "*", schema: "public", table: "bot_status" },
        () => void refresh())
      .subscribe();
    const t = setInterval(refresh, 30_000);
    return () => { alive = false; clearInterval(t); void supabase.removeChannel(ch); };
  }, []);

  const color = online ? "var(--game-green)" : "var(--destructive)";
  return (
    <span
      title={lastSeen ? `Bot last seen: ${new Date(lastSeen).toLocaleTimeString()}` : "Bot offline"}
      className="inline-flex items-center gap-2 text-[11px] font-pixel text-white/85 px-3 py-1.5 rounded-full glass leading-none whitespace-nowrap"
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{
          backgroundColor: `hsl(${color})`,
          boxShadow: `0 0 10px hsl(${color})`,
          animation: online ? "live-dot 1.6s infinite" : undefined,
        }}
      />
      MC-BOT {online ? "ONLINE" : "OFFLINE"}
    </span>
  );
};
