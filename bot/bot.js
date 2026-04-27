// bot.js — standalone Mineflayer bot (auto-reconnect, anti-AFK, withdraw poller)
// HugoSMP message formats supported:
//   [Nachricht] PlayerName -> Du: 123456          (incoming whisper to bot)
//   [Msg] PlayerName -> Du: 123456                (alt prefix)
//   [PM] PlayerName -> Du: 123456                 (alt prefix)
//   [Nachricht] Du -> PlayerName: ...             (OUTGOING — must be ignored)
//   [Pay] PlayerName hat dir $1.00 überwiesen (Memo: ABC123)
//   PlayerName sent you $1.00 (memo: ABC123)
require('dotenv').config();
const mineflayer = require('mineflayer');

const {
  WEBHOOK_URL, BOT_WEBHOOK_SECRET,
  MC_EMAIL, MC_PASSWORD, MC_HOST, MC_PORT, MC_VERSION,
  DEBUG_CHAT,
} = process.env;

if (!WEBHOOK_URL || !BOT_WEBHOOK_SECRET || !MC_EMAIL) {
  console.error('Missing env (WEBHOOK_URL/BOT_WEBHOOK_SECRET/MC_EMAIL)');
  process.exit(1);
}

// ---- Regex (HugoSMP-tuned) -------------------------------------------------
// Strip Minecraft color codes (§a, §c, etc.) and surrounding chat brackets.
const stripColors = (s) => s.replace(/§[0-9a-fk-or]/gi, '');

// Incoming whisper — accept ANY 6-digit code that appears together with a sender name and "-> Du" / "-> You" / "whispers to you".
// Examples accepted:
//   "[Nachricht] m0ntrex -> Du: 469203"
//   "[Other] [Nachricht] m0ntrex -> Du: 469203"
//   "Other: [Nachricht] m0ntrex -> Du: 469203"
//   "m0ntrex whispers to you: 469203"
//   "[CHAT] [m0ntrex -> wh1tegames] 469203"
const LOGIN_RE = /(\w{2,16})\s*(?:->\s*(?:Du|You|[\w]+)|whispers\s+to\s+you)\]?\s*[:\s]+.*?(\d{6})\b/i;

// Outgoing echo (we whispered to someone): "Du -> X:" — MUST be ignored
const OUTGOING_RE = /\bDu\s*->\s*\w+/i;

// Pay formats
const PAY_RE   = /\[Pay\]\s+(\w+)\s+hat dir\s+\$?([\d.,]+)(?:\s+(?:gezahlt|überwiesen|ueberwiesen))?(?:\s+\(Memo:\s*(\w+)\))?/i;
const PAY_RE2  = /(\w+)\s+sent you\s+\$?([\d.,]+)(?:\s+\(memo:?\s*(\w+)\))?/i;

let bot;
let spawned = false;
let spawnWatchdog;

function resolveMinecraftVersion(value) {
  const v = String(value || '').trim();
  if (!v || /^(auto|false|none|null|undefined|0|off)$/i.test(v)) return undefined;
  return v;
}

async function post(payload) {
  try {
    const r = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bot-secret': BOT_WEBHOOK_SECRET },
      body: JSON.stringify(payload),
    });
    const txt = await r.text();
    console.log('[webhook]', payload.type, r.status, txt.slice(0, 160));
    try { return JSON.parse(txt); } catch { return null; }
  } catch (e) { console.error('[webhook err]', e.message); return null; }
}

function handleChat(rawText) {
  const text = stripColors(rawText).trim();
  if (!text) return;
  // Always log every chat line so we can debug whisper detection in production.
  console.log('[chat]', text);

  // Forward EVERY chat line to the webhook — server decides what to do with it.
  // This makes the system robust against unknown HugoSMP message formats.
  post({ type: 'chat', text });

  // Ignore our own outgoing whispers ("Du -> X:")
  if (OUTGOING_RE.test(text)) {
    return;
  }

  // Login code whisper (local fast-path)
  const m = text.match(LOGIN_RE);
  if (m) {
    const ign = m[1];
    const code = m[2];
    if (bot?.username && ign.toLowerCase() === bot.username.toLowerCase()) return;
    console.log('[match-login]', ign, '→', code);
    post({ type: 'login_verify', mc_name: ign, code });
    return;
  }

  // Pay
  const p = text.match(PAY_RE) || text.match(PAY_RE2);
  if (p) {
    const ign = p[1];
    const amount = parseFloat(String(p[2]).replace(',', '.'));
    const token = p[3] || null;
    console.log('[match-pay]', ign, amount, token);
    post({ type: 'deposit', mc_name: ign, amount, token });
  }
}

function start() {
  spawned = false;
  const version = resolveMinecraftVersion(MC_VERSION);
  const opts = {
    host: MC_HOST || 'hugosmp.net',
    port: parseInt(MC_PORT || '25565', 10),
    username: MC_EMAIL,
    password: MC_PASSWORD,
    auth: 'microsoft',
  };
  // Only pin the version if explicitly set in .env, otherwise let mineflayer auto-detect.
  if (version) {
    opts.version = version;
  }
  console.log('[bot] connecting →', opts.host + ':' + opts.port, 'version=', opts.version || 'auto');
  bot = mineflayer.createBot(opts);

  bot.once('login', () => {
    console.log('[bot] authenticated with Minecraft session, waiting for server spawn...');
  });

  bot.once('spawn', () => {
    spawned = true;
    clearTimeout(spawnWatchdog);
    console.log('[bot] online as', bot.username, '— DEBUG_CHAT=', DEBUG_CHAT === '1' ? 'ON' : 'off');
    console.log('[bot] listening for whispers/pay messages now');
    post({ type: 'heartbeat' });
  });

  spawnWatchdog = setTimeout(() => {
    if (!spawned) {
      console.log('[bot] not spawned after 45s — account is NOT fully online yet; check version/auth/server kick/lobby/captcha');
    }
  }, 45_000);

  // messagestr fires for EVERY chat line (system, whisper, broadcast)
  bot.on('messagestr', (text) => handleChat(text));
  // Some servers send via 'message' (json) only — also subscribe defensively.
  bot.on('message', (jsonMsg) => {
    try {
      const t = typeof jsonMsg?.toString === 'function' ? jsonMsg.toString() : String(jsonMsg);
      handleChat(t);
    } catch {}
  });

  bot.on('end', (reason) => {
    spawned = false;
    clearTimeout(spawnWatchdog);
    console.log('[bot] disconnected:', reason || 'no reason', '— reconnect in 10s');
    post({ type: 'offline' });
    setTimeout(start, 10_000);
  });
  bot.on('kicked', (r) => {
    spawned = false;
    console.log('[bot] kicked:', typeof r === 'string' ? r : JSON.stringify(r));
    post({ type: 'offline' });
  });
  bot.on('error', (e) => {
    spawned = false;
    console.error('[bot err]', e?.stack || e?.message || e);
    post({ type: 'offline' });
  });
}

// Heartbeat: only while the Minecraft account is really spawned online.
setInterval(() => {
  if (spawned && bot?.player) post({ type: 'heartbeat' });
}, 30_000);

// Anti-AFK
setInterval(() => { try { bot?.swingArm?.(); } catch {} }, 60_000);

// Withdraw poller — runs /pay <ign> <amount> for each pending order
setInterval(async () => {
  if (!bot || !bot.player) return;
  const r = await post({ type: 'withdraw_poll' });
  const orders = r?.orders ?? [];
  for (const o of orders) {
    if (!o.minecraft_ign) continue;
    const cmd = `/pay ${o.minecraft_ign} ${Number(o.amount_usd).toFixed(2)}`;
    console.log('[withdraw]', cmd);
    bot.chat(cmd);
    await new Promise((res) => setTimeout(res, 2500));
    await post({ type: 'withdraw_complete', order_id: o.id });
  }
}, 8_000);

start();
process.on('SIGINT', () => { try { bot?.quit(); } catch {} process.exit(0); });
