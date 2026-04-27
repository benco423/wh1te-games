# WH1TE Games — Minecraft Bot Bridge

Two ways to bridge Minecraft chat → Supabase webhook:

- **`tail.js`** — tails the MCC (Minecraft Console Client) chatlog while you play normally.
- **`bot.js`** — standalone Mineflayer bot account (auto-reconnect, anti-AFK).

Both POST events to the deployed Edge Function `bot-webhook` (URL below).

## Setup

```bash
cd bot
npm install
cp .env.example .env
# fill in WEBHOOK_URL, BOT_WEBHOOK_SECRET, MC_*
node tail.js     # OR: node bot.js
```

## Deployed Webhook

```
https://hdvhqqctisxnqcltgpuu.supabase.co/functions/v1/bot-webhook
```

Required header on every request: `x-bot-secret: <BOT_WEBHOOK_SECRET>`

## Event types

| type                | payload                                       | what it does                                       |
|---------------------|-----------------------------------------------|----------------------------------------------------|
| `heartbeat`         | `{}`                                          | marks bot online (every 30s)                       |
| `login_verify`      | `{ mc_name, code }`                           | marks login_codes row verified                     |
| `deposit`           | `{ mc_name, amount, token? }`                 | credits wallet_usd, completes deposit order        |
| `withdraw_poll`     | `{}`                                          | returns pending withdraw orders → bot runs `/pay`  |
| `withdraw_complete` | `{ order_id }`                                | marks withdraw order completed                     |

## Tax flow

The platform fee (5%) is deducted automatically by `settle_match` SQL function
when a game finishes. 3.75% of every pot is credited to the IGN configured in
`app_settings.platform_fee.recipient_minecraft_ign` — no extra `/pay` from the
bot needed for in-game match fees.

The `TAX_OWNER_MC_NAME` env var on the Edge Function is reserved for *external*
deposit-fee logic (currently disabled — deposits are credited 1:1).

## PM2 (run forever)

```bash
npm i -g pm2
pm2 start tail.js --name wh1te-tail
pm2 start bot.js  --name wh1te-bot
pm2 save
pm2 startup
```
