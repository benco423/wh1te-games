// Helper endpoint: marks a login code as 'verified'.
// In production this would be called by a Minecraft bot on hugosmp.net.
// For now it's open so the website can simulate verification (e.g. dev/admin tooling).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { code, minecraft_ign } = await req.json();
    if (!code || !minecraft_ign) {
      return new Response(JSON.stringify({ error: "missing" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const { data, error } = await admin
      .from("login_codes")
      .update({ status: "verified", used: true })
      .eq("code", code)
      .eq("minecraft_ign", String(minecraft_ign).toLowerCase().trim())
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .select()
      .maybeSingle();

    if (error || !data) {
      return new Response(JSON.stringify({ error: "not_found_or_used" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
