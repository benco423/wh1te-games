import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Gift, Loader2, Sparkles } from "lucide-react";
import { speak } from "@/lib/tts";

interface Active {
  code: string;
  display_name: string;
  expires_at: string;
}

export const CreatorCodeBox = () => {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState<Active | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState<number>(0);

  useEffect(() => {
    if (!user) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const ms = new Date(active.expires_at).getTime() - Date.now();
      setCooldownLeft(Math.max(0, ms));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);

  async function load() {
    if (!user) return;
    const { data, error } = await supabase
      .from("creator_code_redemptions" as never)
      .select("expires_at, creator_codes(code, display_name)")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error || !data) {
      setActive(null);
      return;
    }
    // @ts-expect-error untyped join until types regen
    const cc = data.creator_codes;
    if (cc) {
      setActive({
        code: cc.code,
        display_name: cc.display_name,
        // @ts-expect-error untyped
        expires_at: data.expires_at,
      });
    }
  }

  async function redeem() {
    if (!user) {
      toast.error("Bitte zuerst einloggen.");
      return;
    }
    const trimmed = code.trim();
    if (!trimmed || trimmed.length < 2 || trimmed.length > 32) {
      toast.error("Code muss 2–32 Zeichen lang sein.");
      return;
    }
    setLoading(true);
    try {
      // 1. find code
      const { data: cc, error: cerr } = await supabase
        .from("creator_codes" as never)
        .select("id, code, display_name, creator_user_id, active")
        .ilike("code", trimmed)
        .maybeSingle();
      if (cerr || !cc) {
        toast.error("Dieser Creator Code existiert nicht.");
        setLoading(false);
        return;
      }
      // @ts-expect-error untyped
      if (!cc.active) {
        toast.error("Dieser Code ist nicht mehr aktiv.");
        setLoading(false);
        return;
      }
      // @ts-expect-error
      if (cc.creator_user_id === user.id) {
        toast.error("Du kannst deinen eigenen Code nicht einlösen.");
        setLoading(false);
        return;
      }

      // 2. upsert redemption (one per user, replaces existing on conflict — but only if cooldown over)
      if (active && cooldownLeft > 0) {
        toast.error("Du kannst erst nach Ablauf deines aktuellen Codes wechseln.");
        setLoading(false);
        return;
      }

      const { error: rerr } = await (supabase.from("creator_code_redemptions" as never) as any)
        .upsert(
          {
            user_id: user.id,
            // @ts-expect-error untyped
            code_id: cc.id,
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            redeemed_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );
      if (rerr) {
        toast.error("Konnte Code nicht einlösen.");
        setLoading(false);
        return;
      }

      // @ts-expect-error
      toast.success(`Creator Code "${cc.display_name}" aktiviert! 🎉`);
      // @ts-expect-error
      speak(`Creator Code von ${cc.display_name} aktiviert. Vielen Dank für deine Unterstützung!`);
      setCode("");
      await load();
    } finally {
      setLoading(false);
    }
  }

  const formatLeft = (ms: number) => {
    const days = Math.floor(ms / (24 * 60 * 60 * 1000));
    const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    const mins = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  return (
    <div
      className="glass-strong rounded-2xl p-6 border border-white/10"
      style={{ boxShadow: "0 0 30px hsl(var(--game-purple) / 0.15)" }}
    >
      <div className="flex items-center gap-3 mb-3">
        <div
          className="h-10 w-10 rounded-lg flex items-center justify-center"
          style={{
            background: "hsl(var(--game-purple) / 0.15)",
            boxShadow: "0 0 18px hsl(var(--game-purple) / 0.4)",
          }}
        >
          <Gift className="h-5 w-5" style={{ color: "hsl(var(--game-purple))" }} />
        </div>
        <div>
          <h3 className="font-pixel text-[12px] text-white">CREATOR CODE</h3>
          <p className="text-[11px] text-white/50">
            Unterstütze deinen Lieblings-Creator (0.5% jeder Game-Gebühr)
          </p>
        </div>
      </div>

      {active ? (
        <div className="mt-4 rounded-lg p-4 bg-white/5 border border-white/10">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] text-white/50 font-pixel">AKTIV</p>
              <p className="font-pixel text-[14px] text-white mt-1">
                <Sparkles className="inline h-4 w-4 mr-1" style={{ color: "hsl(var(--game-gold))" }} />
                {active.display_name}
              </p>
              <p className="text-[11px] text-white/55 mt-1">
                Code: <code className="font-pixel">{active.code}</code>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-white/50">Wechsel in</p>
              <p className="font-pixel text-sm text-game-cyan">{formatLeft(cooldownLeft)}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && redeem()}
              placeholder="CODE EINGEBEN"
              className="flex-1 font-pixel text-[12px] px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none focus:bg-white/10 transition placeholder:text-white/30"
            />
            <button
              onClick={redeem}
              disabled={loading || !code}
              className="font-pixel text-[10px] px-5 rounded-lg bg-white text-black hover:bg-white/90 transition disabled:opacity-40"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "EINLÖSEN"}
            </button>
          </div>
          <p className="mt-2 text-[10px] text-white/40">
            Du kannst pro Woche einen neuen Code einlösen.
          </p>
        </div>
      )}
    </div>
  );
};
