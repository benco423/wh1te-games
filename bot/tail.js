// tail.js — realtime tails Minecraft chatlog, posts events to bot-webhook
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const { WEBHOOK_URL, BOT_WEBHOOK_SECRET, CHATLOG_PATH } = process.env;
const BOT_NAME = String(process.env.BOT_MC_NAME || 'qtasty').toLowerCase();

if (!WEBHOOK_URL || !BOT_WEBHOOK_SECRET || !CHATLOG_PATH) {
  console.error('Missing WEBHOOK_URL / BOT_WEBHOOK_SECRET / CHATLOG_PATH in .env');
  process.exit(1);
}

const stripColors = (s) => String(s).replace(/§[0-9a-fk-or]/gi, '').trim();
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BOT_NAME_RE = escapeRegExp(BOT_NAME);

// Accepts formats like:
// 2026-... Other: [Nachricht] m0ntrex -> Du: 469203
// [Nachricht] m0ntrex -> qtasty: 469203
// m0ntrex whispers to you: 469203
// [CHAT] [m0ntrex -> qtasty] 469203
const LOGIN_RE = new RegExp(
  `(?:^|[\\s\\[])([A-Za-z0-9_]{2,16})\\s*(?:->\\s*(?:Du|You|${BOT_NAME_RE})|whispers\\s+to\\s+you)\\]?\\s*[:\\s]+.*?\\b(\\d{6})\\b`,
  'i'
);
const OUTGOING_RE = new RegExp(`(?:^|[\\s\\[])(?:Du|You|${BOT_NAME_RE})\\s*->\\s*[A-Za-z0-9_]{2,16}`, 'i');

// HugoSMP / standard pay messages received BY the bot. We extract sender + amount.
// Examples we accept:
//   [HugoSMP] Du hast $5000 von m0ntrex erhalten.
//   Du hast 5000$ von m0ntrex erhalten
//   You received $5000 from m0ntrex
//   [Pay] m0ntrex hat dir $5000 (Memo: ABC123)
//   m0ntrex sent you $5000 (memo: ABC123)
const PAY_RE_HUGO = /Du\s+hast\s+\$?([\d.,]+)\$?\s+von\s+(\w+)\s+erhalten/i;
const PAY_RE_EN   = /You\s+received\s+\$?([\d.,]+)\s+from\s+(\w+)/i;
const PAY_RE      = /\[?Pay\]?\s*(\w+)\s+hat\s+dir\s+\$?([\d.,]+)(?:\s+(?:gezahlt|überwiesen|ueberwiesen))?(?:.*?\(Memo:\s*(\w+)\))?/i;
const PAY_RE2     = /(\w+)\s+sent\s+you\s+\$?([\d.,]+)(?:\s+\(memo:?\s*(\w+)\))?/i;

async function post(payload) {
  try {
    const r = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bot-secret': BOT_WEBHOOK_SECRET },
      body: JSON.stringify(payload),
    });
    const txt = await r.text();
    console.log('[webhook]', payload.type, r.status, txt.slice(0, 200));
    return { status: r.status, text: txt };
  } catch (e) {
    console.error('[webhook err]', e.message);
    return null;
  }
}

setInterval(() => post({ type: 'heartbeat' }), 30_000);
post({ type: 'heartbeat' });

// ---- WITHDRAW POLLER ---------------------------------------------------------
// Poll bot-webhook every 5s for pending withdraw orders, then execute /pay in MC.
// Silent skip on any non-200 (covers cold-start 503s / transient errors).

const WITHDRAW_POLL_INTERVAL_MS = 5_000;
const inflight = new Set(); // order ids currently being processed

async function executePayCommand(cmd) {
  // TODO: wire this to your MCC transport. For now logs the command so you can
  // copy/paste into the MCC window. If you add an HTTP bridge to MCC later,
  // replace this body with `await fetch('http://localhost:PORT/cmd', { ... })`.
  console.log('[pay]', cmd);
  return true;
}

async function pollWithdraws() {
  const res = await post({ type: 'withdraw_poll' });
  if (!res || res.status !== 200) return; // silent skip on error / 503 cold start

  let body;
  try { body = JSON.parse(res.text); } catch { return; }
  const orders = Array.isArray(body && body.orders) ? body.orders : [];
  if (!orders.length) return;

  for (const o of orders) {
    if (!o || !o.id || inflight.has(o.id)) continue;
    inflight.add(o.id);
    (async () => {
      try {
        const cmd = o.bot_command || `/pay ${o.minecraft_ign} ${o.amount}`;
        const ok = await executePayCommand(cmd);
        // Wait 2s for the server to process /pay before confirming.
        await new Promise((r) => setTimeout(r, 2000));
        if (ok) {
          await post({ type: 'withdraw_complete', order_id: o.id });
        } else {
          await post({ type: 'withdraw_failed', order_id: o.id, reason: 'bot_failed' });
        }
      } catch (e) {
        console.error('[withdraw err]', e.message);
        // No auto-cancel on transient bot errors — next poll will retry.
      } finally {
        // Keep id in `inflight` one extra cycle so we don't double-pay before
        // the webhook has marked it completed.
        setTimeout(() => inflight.delete(o.id), WITHDRAW_POLL_INTERVAL_MS * 2);
      }
    })();
  }
}

setInterval(pollWithdraws, WITHDRAW_POLL_INTERVAL_MS);
pollWithdraws();

function handleLine(rawLine) {
  const line = stripColors(rawLine);
  if (!line) return;

  console.log('[chat]', line);

  // Always forward every incoming chat line immediately; bot-webhook is the source of truth.
  post({ type: 'chat', text: line });

  if (OUTGOING_RE.test(line)) return;

  const login = line.match(LOGIN_RE);
  if (login) {
    const mcName = login[1].toLowerCase();
    const code = login[2];
    if (mcName !== BOT_NAME) {
      console.log('[match-login]', mcName, '→', code);
      post({ type: 'login_verify', mc_name: mcName, code });
    }
    return;
  }

  // HugoSMP coin amounts use "$6,700" formatting where 6,700 = 6700 coins
  // (NOT $6.70). Strip ALL commas + $ + spaces before parsing, and floor to
  // an integer — coin balances never have decimals on this site.
  const parseCoinAmount = (raw) => {
    const cleaned = String(raw || '').replace(/[$\s,]/g, '');
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? Math.floor(n) : 0;
  };

  // Format A: HugoSMP / EN — amount first, then sender
  const hugo = line.match(PAY_RE_HUGO) || line.match(PAY_RE_EN);
  if (hugo) {
    const amount = parseCoinAmount(hugo[1]);
    const mc = hugo[2].toLowerCase();
    if (amount > 0) {
      console.log('[match-pay/hugo]', mc, amount);
      post({ type: 'deposit', mc_name: mc, amount });
    }
    return;
  }

  // Format B: legacy [Pay] sender hat dir $X / sender sent you $X (Memo optional)
  const pay = line.match(PAY_RE) || line.match(PAY_RE2);
  if (pay) {
    const amount = parseCoinAmount(pay[2]);
    const token = pay[3] || null;
    if (amount > 0) {
      console.log('[match-pay]', pay[1], amount, token);
      post({ type: 'deposit', mc_name: pay[1].toLowerCase(), amount, token });
    }
  }
}

const file = path.resolve(CHATLOG_PATH);
console.log('[tail] watching', file, 'as bot', BOT_NAME);
let pos = fs.existsSync(file) ? fs.statSync(file).size : 0;
let buf = '';
let reading = false;

function readNewLines() {
  if (reading || !fs.existsSync(file)) return;
  const cur = fs.statSync(file);
  if (cur.size < pos) pos = 0;
  if (cur.size === pos) return;

  reading = true;
  const stream = fs.createReadStream(file, { start: pos, end: cur.size - 1 });
  stream.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() || '';
    for (const ln of lines) if (ln.trim()) handleLine(ln);
  });
  stream.on('end', () => { pos = cur.size; reading = false; });
  stream.on('error', (e) => { reading = false; console.error('[tail read err]', e.message); });
}

// fs.watch gives near-instant reaction; watchFile is kept as safe fallback for Windows/Minecraft log behavior.
try { fs.watch(file, { persistent: true }, readNewLines); } catch (e) { console.error('[fs.watch err]', e.message); }
fs.watchFile(file, { interval: 100 }, readNewLines);

process.on('SIGINT', () => { console.log('bye'); process.exit(0); });
