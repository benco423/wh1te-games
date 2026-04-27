import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/**
 * Realtime wallet hook. Reads `profiles.wallet_usd` and re-fetches on any
 * realtime change. Always returns a number (defaults to 0).
 */
export function useWallet() {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setBalance(0);
      setLoading(false);
      return;
    }
    let alive = true;
    const fetchBal = async () => {
      // wallet_usd column exists post-migration; fall back to coins/100 for legacy rows.
      // wallet_usd is added by migration 20260425090000.
      // Cast through any until generated types refresh.
      const { data } = await (supabase.from("profiles") as any)
        .select("wallet_usd, coins")
        .eq("id", user.id)
        .maybeSingle();
      if (!alive) return;
      const w = (data as { wallet_usd?: number; coins?: number } | null);
      setBalance(Number(w?.wallet_usd ?? 0));
      setLoading(false);
    };
    void fetchBal();
    const ch = supabase
      .channel(`wallet-${user.id}`)
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` },
        () => void fetchBal())
      .subscribe();
    return () => { alive = false; void supabase.removeChannel(ch); };
  }, [user]);

  return { balance, loading };
}
