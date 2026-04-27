import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ADMIN_IGNS = ["qtasty", "rzxm", "rtf"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { minecraft_ign } = await req.json();
    if (!minecraft_ign) return json({ error: "missing" }, 400);

    const ign = String(minecraft_ign).toLowerCase().trim();
    if (!ADMIN_IGNS.includes(ign)) return json({ error: "not_admin" }, 403);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const email = `${ign}@wh1tegames.local`;

    const { data: list } = await admin.auth.admin.listUsers();
    const existing = list?.users.find((u) => u.email === email);
    let userId: string;
    if (existing) {
      userId = existing.id;
    } else {
      const { data: created, error: cerr } = await admin.auth.admin.createUser({
        email,
        password: crypto.randomUUID() + crypto.randomUUID(),
        email_confirm: true,
        user_metadata: { minecraft_ign: ign },
      });
      if (cerr || !created.user) throw cerr ?? new Error("createUser failed");
      userId = created.user.id;
    }

    await admin.from("profiles").upsert({
      id: userId,
      username: ign,
      minecraft_ign: ign,
    }, { onConflict: "id" });

    // Ensure admin role exists
    await admin
      .from("user_roles")
      .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });

    const { data: link, error: lerr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (lerr || !link) throw lerr ?? new Error("generateLink failed");

    const props = link.properties as { hashed_token?: string };
    return json({ token_hash: props.hashed_token, email, user_id: userId });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
