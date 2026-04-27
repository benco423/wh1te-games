import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle } from "lucide-react";

interface MaintenanceValue {
  enabled: boolean;
  message: string;
}

export const MaintenanceBanner = () => {
  const [maint, setMaint] = useState<MaintenanceValue | null>(null);

  useEffect(() => {
    const load = async () => {
      const { data } = await (supabase.from("app_settings" as never) as any)
        .select("value")
        .eq("key", "maintenance")
        .maybeSingle();
      if (data?.value) setMaint(data.value as MaintenanceValue);
    };
    void load();

    const ch = supabase
      .channel("maintenance-banner")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "app_settings", filter: "key=eq.maintenance" },
        (payload) => {
          const row = payload.new as { value?: MaintenanceValue };
          if (row?.value) setMaint(row.value);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  if (!maint?.enabled) return null;

  return (
    <div
      className="fixed top-0 inset-x-0 z-50 px-4 py-2 text-center font-pixel text-[11px] flex items-center justify-center gap-2"
      style={{
        background: "hsl(var(--game-red) / 0.95)",
        color: "white",
        boxShadow: "0 4px 20px hsl(var(--game-red) / 0.4)",
      }}
    >
      <AlertTriangle className="h-4 w-4" />
      <span>WARTUNGSMODUS · {maint.message}</span>
    </div>
  );
};
