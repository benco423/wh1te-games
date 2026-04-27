# Minecraft-Bot Integration — Architektur & Umsetzungsplan

> Status: **PLAN / TODO**. Code unten ist die Blaupause für die nächste Iteration.
> Author-Note: Erstellt am 2026-04-25 — User hatte keine Credits mehr für Implementierung.

## Ziel

Ein Minecraft-Bot (Account `wh1tegames` auf `hugosmp.net`) liest den **Console-Chat
des Minecraft-Launchers** mit. Über diesen Chat wickelt der Bot drei Dinge ab:

1. **Login-Verify** (existiert bereits via `verify-login-code` Edge Function)
2. **Einzahlungen** — Spieler zahlt mit `/pay wh1tegames <amount> <token>` ein,
   Bot bestätigt → Wallet-USD wird gutgeschrieben.
3. **Auszahlungen** — Spieler bestellt Auszahlung im Web → Bot überweist
   ingame `/pay <ign> <amount>`.
4. **Fee-Routing** — 3.75 % jedes Game-Pots werden automatisch dem
   `recipient_minecraft_ign` (siehe `app_settings.platform_fee`) gutgeschrieben.

## Komponenten

```
┌──────────────┐     HTTPS      ┌────────────────┐     pg/RPC    ┌──────────┐
│  Web (UI)    │ ───────────►   │ Edge Functions │ ────────────► │ Supabase │
│  React       │                │ (Deno)         │               │ Postgres │
└──────────────┘                └────────┬───────┘               └────┬─────┘
                                         ▲                            │
                                  HTTPS  │ webhook                    │ realtime
                                         │                            ▼
                                ┌────────┴────────┐         ┌──────────────────┐
                                │ Mineflayer-Bot  │  ◄────  │ wallet_orders    │
                                │ (eigener VPS)   │         │ (pending tokens) │
                                └─────────────────┘         └──────────────────┘
```

Der Bot **läuft NICHT in Supabase / Lovable** (Mineflayer braucht dauerhaften
TCP zu `hugosmp.net:25565`). Er läuft auf einem eigenen Server (Railway,
Fly.io, Hetzner, Pi…). Bot ↔ Backend reden via HTTPS gegen unsere Edge Functions
mit einem `BOT_SHARED_SECRET`.

## DB-Schema (bereits angelegt)

`migrations/20260425090000_wallet_usd_and_transactions.sql`:

- `profiles.wallet_usd numeric(14,2)`
- `wallet_transactions` — append-only ledger
- `wallet_orders` — offene Deposit/Withdraw-Aufträge (mit `short_token`,
  `expires_at`, `bot_command`)
- `app_settings.platform_fee` — `{ "fee_pct": 3.75, "recipient_minecraft_ign": "qtasty" }`
- RPC `public.settle_match(p_match_id, p_winner, p_loser, p_stake)` —
  atomar Stake abbuchen, Fee 3.75 % an Recipient, Rest an Winner.

## Edge-Functions die noch fehlen

### `bot-deposit-confirm` (Bot ➜ Backend)
Bot ruft auf, wenn er eine Zahlung im Chat liest.
```
POST /functions/v1/bot-deposit-confirm
Headers: x-bot-secret: <BOT_SHARED_SECRET>
Body: { "minecraft_ign": "Steve", "amount_usd": 25.00, "short_token": "AB12CD" }
```
Algorithmus:
1. Order per `short_token` finden, `status='pending'`, `expires_at > now()`.
2. `amount_usd` muss exakt matchen (oder >= ).
3. Transaktional:
   - `UPDATE profiles SET wallet_usd = wallet_usd + amount`
   - `INSERT wallet_transactions (kind='deposit', ...)`
   - `UPDATE wallet_orders SET status='completed', completed_at=now()`
4. Realtime-Channel pingt das Web-UI (über Supabase realtime auf `wallet_orders`).

### `bot-withdraw-poll` (Bot ➜ Backend)
Bot fragt periodisch nach offenen Auszahlungen:
```
GET /functions/v1/bot-withdraw-poll
Headers: x-bot-secret: <BOT_SHARED_SECRET>
→ [{ id, minecraft_ign, amount_usd, short_token }]
```
Pro Order:
1. Bot tippt `/pay <ign> <amount>` ingame.
2. Wartet auf Server-Confirm-Message.
3. Ruft `bot-withdraw-complete` mit der Order-ID.

### `bot-withdraw-complete`
Wie deposit-confirm aber `kind='withdraw'`, Amount **negativ**.

### `create-deposit-order` (Web ➜ Backend) — bereits Pattern wie `login_codes`
User klickt im Web auf "Einzahlen", gibt Betrag ein:
1. RLS-Check: User eingeloggt.
2. Generate `short_token` (6 Zeichen, A-Z0-9, Crockford-Base32).
3. `INSERT wallet_orders` mit `expires_at = now() + 15min`,
   `bot_command = '/pay wh1tegames ' || amount || ' ' || token`.
4. Return `{ token, command, expires_at }`.

### `create-withdraw-order`
1. Check `profiles.wallet_usd >= amount`.
2. Sofort RESERVIEREN: `UPDATE profiles SET wallet_usd = wallet_usd - amount`
   + `INSERT wallet_transactions (kind='withdraw' amount=-x meta={status:'reserved'})`.
3. `INSERT wallet_orders kind='withdraw' status='pending'` — Bot pollt.
4. Bei Bot-Fail (timeout) RPC `refund_withdraw(order_id)` macht es rückgängig.

## Mineflayer-Bot (separates Repo `/bot`)

```bash
mkdir -p bot && cd bot
npm init -y
npm install mineflayer dotenv node-fetch
```

`bot/index.js`:
```js
import mineflayer from 'mineflayer';
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const BOT_SECRET = process.env.BOT_SHARED_SECRET;

const bot = mineflayer.createBot({
  host: 'hugosmp.net',
  username: process.env.MC_EMAIL,
  password: process.env.MC_PASSWORD,
  auth: 'microsoft',
  version: '1.20.4',
});

bot.on('spawn', () => console.log('Bot online as', bot.username));

// 1. Listen for incoming /pay messages from server-side broadcasts
//    HugoSMP format: "[Pay] Steve hat dir $25.00 gezahlt (Memo: AB12CD)"
const PAY_RE = /^\[Pay\] (\w+) hat dir \$([\d.]+) gezahlt \(Memo: (\w+)\)$/;

bot.on('message', async (jsonMsg) => {
  const text = jsonMsg.toString();
  const m = text.match(PAY_RE);
  if (!m) return;
  const [, ign, amount, token] = m;
  await fetch(`${SUPABASE_URL}/functions/v1/bot-deposit-confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-bot-secret': BOT_SECRET },
    body: JSON.stringify({ minecraft_ign: ign, amount_usd: parseFloat(amount), short_token: token }),
  });
});

// 2. Poll for pending withdrawals every 8s
setInterval(async () => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/bot-withdraw-poll`, {
    headers: { 'x-bot-secret': BOT_SECRET },
  });
  const orders = await r.json();
  for (const o of orders) {
    bot.chat(`/pay ${o.minecraft_ign} ${o.amount_usd.toFixed(2)}`);
    await new Promise(r => setTimeout(r, 2000));
    await fetch(`${SUPABASE_URL}/functions/v1/bot-withdraw-complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-bot-secret': BOT_SECRET },
      body: JSON.stringify({ order_id: o.id }),
    });
  }
}, 8000);

// 3. Listen for /msg <bot> <code> login codes (existing flow)
const LOGIN_RE = /^\[MSG\] (\w+) -> wh1tegames: (\d{6})$/;
bot.on('message', async (j) => {
  const m = j.toString().match(LOGIN_RE);
  if (!m) return;
  const [, ign, code] = m;
  await fetch(`${SUPABASE_URL}/functions/v1/verify-login-code`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ minecraft_ign: ign, code }),
  });
});
```

## Secrets / ENV (per Lovable Cloud Secrets-Tab)

- `BOT_SHARED_SECRET` — generiert per `openssl rand -hex 32`
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (für Edge Functions, nicht Bot)

Bot-VPS:
- `MC_EMAIL`, `MC_PASSWORD` (Microsoft-Account des Bot-Users `wh1tegames`)
- `BOT_SHARED_SECRET`, `SUPABASE_URL`

## Reihenfolge der Implementierung (für nächsten Tag)

1. ⬜ Migration aus diesem Repo deployen (passiert automatisch beim push)
2. ⬜ `BOT_SHARED_SECRET` in Lovable Secrets anlegen
3. ⬜ Edge Function `create-deposit-order` schreiben + UI im Profil-Modal
4. ⬜ Edge Function `bot-deposit-confirm` schreiben (HMAC-Header check)
5. ⬜ Edge Function `create-withdraw-order` + Refund-RPC
6. ⬜ Edge Function `bot-withdraw-poll` + `bot-withdraw-complete`
7. ⬜ `bot/` Repo separat anlegen, auf Railway deployen
8. ⬜ Match-Engine: bei game over `supabase.rpc('settle_match', { ... })` aufrufen.
   In `Lobbies.tsx` / `PlayReplika.tsx` an der Stelle wo der Winner feststeht.
9. ⬜ Wallet-Anzeige im Web (Navbar + Profile) auf `profiles.wallet_usd` mappen.

## Sicherheit

- Alle Edge Functions die der Bot ruft: **BOT_SHARED_SECRET** prüfen, sonst 401.
- Idempotency: `bot-deposit-confirm` darf eine Order nur EINMAL completen
  (per `UPDATE ... WHERE status='pending'` + `RETURNING`).
- Rate-limit poll auf 1/sec.
- Ledger ist append-only — niemals UPDATE/DELETE auf `wallet_transactions`.

