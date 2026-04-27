// Creates a pending login_code for an unauthenticated user.
// Called from the AuthModal before the user has any auth session,
// so it must run with the service role to bypass RLS.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return j({ error: "method_not_allowed" }, 405);

  try {
    const { minecraft_ign } = await req.json();
    const ign = String(minecraft_ign ?? "").toLowerCase().trim();
    if (!/^[a-z0-9_]{3,16}$/.test(ign)) {
      return j({ error: "invalid_ign" }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Invalidate any older pending codes for this IGN
    await admin
      .from("login_codes")
      .update({ status: "used" })
      .eq("minecraft_ign", ign)
      .eq("status", "pending");

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expires_at = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { data, error } = await admin
      .from("login_codes")
      .insert({ code, minecraft_ign: ign, expires_at, status: "pending" })
      .select("id, code, expires_at")
      .single();

    if (error || !data) {
      console.error("create-login-code insert error", error);
      return j({ error: "insert_failed" }, 500);
    }

    return j({ id: data.id, code: data.code, expires_at: data.expires_at });
  } catch (e) {
    console.error("create-login-code error", e);
    return j({ error: String(e) }, 500);
  }
});

function j(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
