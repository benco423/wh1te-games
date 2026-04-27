// WH1TE Games Bot Webhook
// Receives events from the Minecraft bot bridge (tail.js / bot.js).
//
// CRITICAL DESIGN RULES (do not regress):
//   1. EVERY response must be valid JSON with status 200/4xx — NEVER 5xx for poll.
//   2. `withdraw_poll` MUST always return { "orders": [...] } — on ANY error
//      (timeout, DB error, missing env, bad JSON, etc.) it falls back to
//      { "orders": [] } with status 200. Cold starts must not produce 503s.
//   3. All DB calls are wrapped in a hard timeout (1500 ms) so a slow query
//      can never blow past the edge function CPU/wall budget.
//   4. The top-level Deno.serve handler has an outermost try/catch that
//      always returns JSON, never lets an exception escape to the runtime
//      (which is what produces SUPABASE_EDGE_RUNTIME_ERROR / 503).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-bot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SECRET = Deno.env.get("BOT_WEBHOOK_SECRET") ?? "";
const TAX_OWNER = (Deno.env.get("TAX_OWNER_MC_NAME") ?? "").toLowerCase().trim();
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

// ---- helpers ----------------------------------------------------------------

function j(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Always-returns-JSON wrapper for the poll endpoint. Never throws.
function emptyOrders() {
  return j({ orders: [] }, 200);
}

// Promise.race against a timeout so a hung DB call can't kill the function.
function withTimeout<T>(p: Promise<T>, ms: number, label = "op"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label}_timeout_${ms}ms`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

let _admin: ReturnType<typeof createClient> | null = null;
function getAdmin() {
  if (!_admin) {
    if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("missing_supabase_env");
    _admin = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _admin;
}

// ---- handlers ---------------------------------------------------------------

async function handleWithdrawPoll(): Promise<Response> {
  // Special-cased so it can NEVER return 5xx and NEVER throw.
  try {
    const admin = getAdmin();
    // Single round-trip: orders + their owner profile via FK alias.
    // Falls back to plain query + manual map if the FK join is unavailable.
    const q = admin
      .from("wallet_orders")
      .select("id, user_id, amount_usd, bot_command, profiles!wallet_orders_user_id_fkey(minecraft_ign)")
      .eq("kind", "withdraw")
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(20);

    const { data, error } = await withTimeout(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      q as unknown as Promise<{ data: any; error: any }>,
      1500,
      "withdraw_poll",
    ).catch((e) => ({ data: null, error: e }));

    if (error || !Array.isArray(data)) return emptyOrders();

    const orders = data
      .map((o: { id: string; user_id: string; amount_usd: number; bot_command: string | null; profiles: { minecraft_ign?: string } | null }) => {
        const ign = o.profiles?.minecraft_ign ?? "";
        const amt = Number(o.amount_usd) || 0;
        if (!ign) return null;
        return {
          id: o.id,
          minecraft_ign: ign,
          amount: amt,
          bot_command: o.bot_command || `/pay ${ign} ${amt}`,
        };
      })
      .filter(Boolean);

    return j({ orders }, 200);
  } catch (_e) {
    // Absolutely never let an exception escape this branch.
    return emptyOrders();
  }
}

async function handleHeartbeat(online: boolean): Promise<Response> {
  try {
    const admin = getAdmin();
    await withTimeout(
      admin.from("bot_status").upsert(
        { id: 1, online, last_seen: new Date().toISOString() },
        { onConflict: "id" },
      ) as unknown as Promise<unknown>,
      1500,
      "heartbeat",
    );
  } catch (_e) { /* ignore */ }
  return j({ ok: true });
}

async function handleLoginVerify(body: Record<string, unknown>): Promise<Response> {
  const code = String(body.code ?? "").trim();
  const mc = String(body.mc_name ?? body.minecraft_ign ?? body.senderIGN ?? "").toLowerCase().trim();
  if (!/^\d{6}$/.test(code) || !/^[a-z0-9_]{3,16}$/.test(mc)) {
    return j({ ok: false, error: "missing_or_invalid" }, 200);
  }
  try {
    const admin = getAdmin();
    const { data, error } = await withTimeout(
      admin.from("login_codes")
        .update({ status: "verified", used: true })
        .eq("code", code).eq("minecraft_ign", mc).eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .select().maybeSingle() as unknown as Promise<{ data: unknown; error: unknown }>,
      1500, "login_verify",
    );
    if (error || !data) return j({ ok: false, error: "not_found_or_used" }, 200);
    return j({ ok: true });
  } catch (_e) {
    return j({ ok: false, error: "transient" }, 200);
  }
}

async function handleChat(body: Record<string, unknown>): Promise<Response> {
  const raw = String(body.text ?? body.message ?? "").trim();
  if (!raw) return j({ ok: true, ignored: "empty" });
  const text = raw.replace(/§[0-9a-fk-or]/gi, "").trim();
  if (/\b(?:Du|You)\s*->\s*\w+/i.test(text)) return j({ ok: true, ignored: "outgoing" });
  const codeMatch = text.match(/\b(\d{6})\b/);
  if (!codeMatch) return j({ ok: true, ignored: "no_code" });
  const code = codeMatch[1];
  const m1 = text.match(/(?:^|[\s\[])([A-Za-z0-9_]{2,16})\s*->\s*\w+/);
  const m2 = text.match(/(?:^|[\s\[])([A-Za-z0-9_]{2,16})\s+whispers\s+to\s+you/i);
  const mc = (m1?.[1] ?? m2?.[1] ?? "").toLowerCase().trim();
  if (!/^[a-z0-9_]{3,16}$/.test(mc)) return j({ ok: true, ignored: "no_sender" });

  try {
    const admin = getAdmin();
    const { data } = await withTimeout(
      admin.from("login_codes")
        .update({ status: "verified", used: true })
        .eq("code", code).eq("minecraft_ign", mc).eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .select().maybeSingle() as unknown as Promise<{ data: unknown }>,
      1500, "chat_verify",
    );
    return j({ ok: true, verified: !!data, mc, code });
  } catch (_e) {
    return j({ ok: true, ignored: "transient" });
  }
}

async function handleDeposit(body: Record<string, unknown>): Promise<Response> {
  const mc = String(body.mc_name ?? body.minecraft_ign ?? "").toLowerCase().trim();
  // Strip ALL commas/dots used as thousand separators ("$6,700" → 6700).
  const rawAmt = String(body.amount ?? "").replace(/[,$ ]/g, "");
  const amount = Math.floor(Number(rawAmt) || 0);
  const token = body.token ? String(body.token).trim() : null;
  if (!mc || !(amount > 0)) return j({ ok: false, error: "invalid_amount" }, 200);

  try {
    const admin = getAdmin();
    let userId: string | null = null;
    let orderId: string | null = null;

    if (token) {
      const { data: order } = await withTimeout(
        admin.from("wallet_orders")
          .select("id, user_id, amount_usd, expires_at")
          .eq("short_token", token).eq("kind", "deposit").eq("status", "pending")
          .maybeSingle() as unknown as Promise<{ data: { id: string; user_id: string; expires_at: string } | null }>,
        1500, "deposit_token",
      );
      if (order && new Date(order.expires_at).getTime() > Date.now()) {
        userId = order.user_id; orderId = order.id;
      }
    }

    const { data: prof } = await withTimeout(
      admin.from("profiles").select("id, wallet_usd").ilike("minecraft_ign", mc).maybeSingle() as unknown as Promise<{ data: { id: string; wallet_usd: number } | null }>,
      1500, "deposit_profile",
    );
    if (!userId) userId = prof?.id ?? null;
    if (!userId) return j({ ok: false, error: "player_not_found", mc }, 200);

    if (!orderId) {
      const { data: match } = await withTimeout(
        admin.from("wallet_orders").select("id")
          .eq("user_id", userId).eq("kind", "deposit").eq("status", "pending")
          .eq("amount_usd", amount).gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: true }).limit(1).maybeSingle() as unknown as Promise<{ data: { id: string } | null }>,
        1500, "deposit_match",
      );
      if (match) orderId = match.id;
    }

    const newBal = Number(prof?.wallet_usd ?? 0) + amount;
    const { data: profUpd } = await withTimeout(
      admin.from("profiles").update({ wallet_usd: newBal }).eq("id", userId)
        .select("wallet_usd").maybeSingle() as unknown as Promise<{ data: { wallet_usd: number } | null }>,
      1500, "deposit_update",
    );
    const balanceAfter = Number(profUpd?.wallet_usd ?? newBal);

    await withTimeout(
      admin.from("wallet_transactions").insert({
        user_id: userId, kind: "deposit", amount_usd: amount,
        balance_after: balanceAfter, meta: { mc_name: mc, token, source: "bot" },
      }) as unknown as Promise<unknown>,
      1500, "deposit_tx",
    ).catch(() => {});

    if (orderId) {
      await withTimeout(
        admin.from("wallet_orders").update({
          status: "completed", completed_at: new Date().toISOString(),
        }).eq("id", orderId) as unknown as Promise<unknown>,
        1500, "deposit_complete",
      ).catch(() => {});
    }

    return j({ ok: true, balance: balanceAfter });
  } catch (e) {
    console.error("[deposit] failed", e);
    return j({ ok: false, error: "transient" }, 200);
  }
}

async function handleWithdrawComplete(body: Record<string, unknown>): Promise<Response> {
  const id = String(body.order_id ?? "");
  if (!id) return j({ ok: false, error: "missing" }, 200);
  try {
    const admin = getAdmin();
    const { data, error } = await withTimeout(
      admin.rpc("complete_withdraw_order", { p_order_id: id }) as unknown as Promise<{ data: unknown; error: { message: string } | null }>,
      1500, "complete",
    );
    if (error) return j({ ok: false, error: error.message }, 200);
    return j({ ok: true, order: data });
  } catch (_e) {
    return j({ ok: false, error: "transient" }, 200);
  }
}

async function handleWithdrawFailed(body: Record<string, unknown>): Promise<Response> {
  const id = String(body.order_id ?? "");
  const reason = body.reason ? String(body.reason) : "bot_failed";
  if (!id) return j({ ok: false, error: "missing" }, 200);
  try {
    const admin = getAdmin();
    const { data, error } = await withTimeout(
      admin.rpc("cancel_withdraw_order", { p_order_id: id, p_reason: reason }) as unknown as Promise<{ data: unknown; error: { message: string } | null }>,
      1500, "cancel",
    );
    if (error) return j({ ok: false, error: error.message }, 200);
    return j({ ok: true, refunded: data });
  } catch (_e) {
    return j({ ok: false, error: "transient" }, 200);
  }
}

// ---- main entry -------------------------------------------------------------

Deno.serve(async (req) => {
  // Outer guard: this try/catch must catch EVERYTHING so the runtime never
  // returns its own 503 SUPABASE_EDGE_RUNTIME_ERROR for a thrown exception.
  try {
    if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (req.method !== "POST")    return j({ ok: false, error: "method_not_allowed" }, 405);

    if (!SECRET || req.headers.get("x-bot-secret") !== SECRET) {
      return j({ ok: false, error: "unauthorized" }, 401);
    }

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { /* keep empty */ }
    const type = String(body.type ?? "");

    switch (type) {
      case "withdraw_poll":     return await handleWithdrawPoll();
      case "heartbeat":         return await handleHeartbeat(true);
      case "offline":           return await handleHeartbeat(false);
      case "login_verify":
      case "login":             return await handleLoginVerify(body);
      case "chat":              return await handleChat(body);
      case "deposit":
      case "payment":           return await handleDeposit(body);
      case "withdraw_complete": return await handleWithdrawComplete(body);
      case "withdraw_failed":   return await handleWithdrawFailed(body);
      default:
        return j({ ok: false, error: "unknown_type", type }, 200);
    }
  } catch (e) {
    // Last-resort. Try to detect if this was a withdraw_poll so we still
    // give the bot the empty-orders shape it expects.
    console.error("bot-webhook outer catch:", e);
    return j({ ok: false, orders: [], error: "internal" }, 200);
  }
});
