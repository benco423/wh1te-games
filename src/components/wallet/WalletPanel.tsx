import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatUsd, PLATFORM_FEE_PCT } from "@/lib/money";
import {
  Wallet, ArrowDownToLine, ArrowUpFromLine, Copy, Check, Loader2, Clock, X,
} from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound";
import { CashRain } from "@/components/wallet/CashRain";

interface WalletOrder {
  id: string;
  kind: "deposit" | "withdraw";
  amount_usd: number;
  status: "pending" | "completed" | "cancelled" | "expired";
  bot_command: string;
  short_token: string;
  created_at: string;
  completed_at: string | null;
}

interface WalletTx {
  id: string;
  kind: string;
  amount_usd: number;
  balance_after: number;
  created_at: string;
  meta: Record<string, unknown>;
}

const BOT_NAME = "wh1tegames";

export function WalletPanel({ balance, ign, userId }: { balance: number; ign: string; userId: string }) {
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState<number>(10);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<WalletOrder[]>([]);
  const [txs, setTxs] = useState<WalletTx[]>([]);
  const [cashRain, setCashRain] = useState<{ amount: number } | null>(null);
  const [successFlash, setSuccessFlash] = useState<{ amount: number } | null>(null);
  const seenTxIdsRef = useRef<Set<string>>(new Set());

  const depositCommand = useMemo(() => `/pay ${BOT_NAME} ${amount}`, [amount]);

  /* Load + realtime: orders */
  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      const { data } = await supabase
        .from("wallet_orders")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10);
      setOrders((data ?? []) as WalletOrder[]);
    };
    void load();
    const ch = supabase
      .channel(`wallet-orders-${userId}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "wallet_orders", filter: `user_id=eq.${userId}` },
        () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [userId]);

  /* Load + realtime: transactions */
  useEffect(() => {
    if (!userId) return;
    const load = async (initial = false) => {
      const { data } = await supabase
        .from("wallet_transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      const list = (data ?? []) as unknown as WalletTx[];

      // Detect new "deposit" transactions and trigger the cash-rain celebration.
      if (!initial) {
        const newDeposits = list.filter(
          (t) => t.kind === "deposit" && !seenTxIdsRef.current.has(t.id) && Number(t.amount_usd) > 0,
        );
        if (newDeposits.length > 0) {
          const total = newDeposits.reduce((s, t) => s + Number(t.amount_usd), 0);
          playSound("open");
          setCashRain({ amount: total });
          setSuccessFlash({ amount: total });
          // Auto-hide the in-card success banner after 6s — CashRain has its own lifecycle.
          setTimeout(() => setSuccessFlash(null), 6000);
        }
      }
      list.forEach((t) => seenTxIdsRef.current.add(t.id));
      setTxs(list);
    };
    void load(true);
    const ch = supabase
      .channel(`wallet-tx-${userId}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "wallet_transactions", filter: `user_id=eq.${userId}` },
        () => void load(false))
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [userId]);

  const copy = async (txt: string) => {
    await navigator.clipboard.writeText(txt);
    setCopied(true);
    playSound("click");
    toast.success("Befehl kopiert!");
    setTimeout(() => setCopied(false), 1500);
  };

  /* Deposit: create a pending order so we can match the /pay automatically */
  const createDepositOrder = async () => {
    if (amount <= 0) { toast.error("Betrag ungültig"); return; }
    setSubmitting(true);
    const token = Math.random().toString(36).slice(2, 8).toUpperCase();
    const { error } = await supabase.from("wallet_orders").insert({
      user_id: userId,
      kind: "deposit",
      amount_usd: amount,
      short_token: token,
      bot_command: depositCommand,
      expires_at: new Date(Date.now() + 30 * 60_000).toISOString(),
    });
    setSubmitting(false);
    if (error) { toast.error("Fehler: " + error.message); return; }
    toast.success("Order erstellt — führe jetzt im Spiel aus!");
    playSound("open");
    void copy(depositCommand);
  };

  /* Withdraw: atomic via RPC (deducts immediately, creates pending order for bot) */
  const requestWithdraw = async () => {
    if (amount <= 0) { toast.error("Betrag ungültig"); return; }
    if (amount > balance) { toast.error("Nicht genug Guthaben"); return; }
    setSubmitting(true);
    const { error } = await supabase.rpc("request_withdraw", { p_amount: amount });
    setSubmitting(false);
    if (error) {
      const map: Record<string, string> = {
        insufficient_balance: "Nicht genug Guthaben",
        no_minecraft_ign: "Kein Minecraft-Account verbunden",
        invalid_amount: "Betrag ungültig",
      };
      const key = (error.message || "").replace(/^.*:\s*/, "").trim();
      toast.error(map[key] ?? "Fehler: " + error.message);
      return;
    }
    toast.success(`Auszahlung beantragt — Bot überweist gleich an ${ign}`);
    playSound("open");
  };

  const cancelOrder = async (id: string) => {
    const { error } = await supabase.rpc("cancel_withdraw_order", { p_order_id: id, p_reason: "user_cancelled" });
    if (error) { toast.error("Fehler: " + error.message); return; }
    toast.success("Auszahlung storniert — Geld zurück auf dem Konto");
  };

  const pendingDeposits = orders.filter((o) => o.kind === "deposit" && o.status === "pending");
  const pendingWithdraws = orders.filter((o) => o.kind === "withdraw" && o.status === "pending");

  return (
    <div className="space-y-5">
      {cashRain && <CashRain amount={cashRain.amount} onDone={() => setCashRain(null)} />}
      <div className="glass-strong rounded-2xl p-6 border border-white/10 animate-fade-up"
        style={{ boxShadow: "0 0 30px hsl(var(--game-green) / 0.18)" }}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5" style={{ color: "hsl(var(--game-green))" }} />
            <h3 className="font-pixel text-[12px] text-white">WALLET</h3>
          </div>
          <span className="font-pixel text-[9px] text-white/40">Fee {PLATFORM_FEE_PCT}%</span>
        </div>
        <p className="font-pixel text-3xl text-glow-sm mb-1" style={{ color: "hsl(var(--game-green))" }}>
          {formatUsd(balance)}
        </p>
        <p className="text-[11px] text-white/45 mb-5">Verfügbares Guthaben</p>

        {/* Mode toggle */}
        <div className="grid grid-cols-2 gap-2 mb-3 p-1 rounded-lg bg-white/5">
          {(["deposit", "withdraw"] as const).map((m) => (
            <button key={m}
              onClick={() => { setMode(m); playSound("click"); }}
              className={`font-pixel text-[10px] py-2 rounded-md flex items-center justify-center gap-1.5 transition ${
                mode === m ? "bg-white text-black" : "text-white/60 hover:text-white"
              }`}>
              {m === "deposit" ? <ArrowDownToLine className="h-3 w-3" /> : <ArrowUpFromLine className="h-3 w-3" />}
              {m === "deposit" ? "EINZAHLEN" : "AUSZAHLEN"}
            </button>
          ))}
        </div>

        {/* Amount */}
        <div className="flex gap-2 mb-3">
          <div className="flex-1 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/45">$</span>
            <input
              type="number"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full pl-7 pr-3 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white font-mono"
            />
          </div>
          {[10, 100, 1000].map((v) => (
            <button key={v} onClick={() => { setAmount(v); playSound("click"); }}
              className="font-pixel text-[10px] px-3 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition">
              ${v}
            </button>
          ))}
        </div>

        {mode === "deposit" ? (
          <>
            {/* Live status: success > waiting > idle hint */}
            {successFlash ? (
              <div className="rounded-lg p-4 mb-3 border-2 animate-fade-up text-center"
                style={{
                  background: "hsl(var(--game-green) / 0.18)",
                  borderColor: "hsl(var(--game-green))",
                  boxShadow: "0 0 30px hsl(var(--game-green) / 0.55)",
                }}>
                <p className="font-pixel text-[10px] text-game-green mb-1">✓ EINZAHLUNG BESTÄTIGT</p>
                <p className="font-pixel text-2xl text-white text-glow-sm">+{formatUsd(successFlash.amount)}</p>
                <p className="text-[10px] text-white/60 mt-1">Guthaben wurde sofort gutgeschrieben.</p>
              </div>
            ) : pendingDeposits.length > 0 ? (
              <div className="rounded-lg p-4 mb-3 border animate-pulse-soft"
                style={{
                  background: "hsl(var(--game-cyan) / 0.10)",
                  borderColor: "hsl(var(--game-cyan) / 0.45)",
                  boxShadow: "0 0 20px hsl(var(--game-cyan) / 0.25)",
                }}>
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin" style={{ color: "hsl(var(--game-cyan))" }} />
                  <div className="flex-1 min-w-0">
                    <p className="font-pixel text-[10px] text-game-cyan">WARTE AUF ZAHLUNG IM SPIEL…</p>
                    <p className="text-[11px] text-white/70 mt-0.5">
                      Führe <code className="font-mono text-white">{pendingDeposits[0].bot_command}</code> auf hugosmp.net aus.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="rounded-lg bg-black/40 border border-white/10 p-3 mb-3">
              <p className="text-[10px] font-pixel text-white/40 mb-2">IM SPIEL AUSFÜHREN</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 font-mono text-sm text-game-cyan break-all">{depositCommand}</code>
                <button onClick={() => copy(depositCommand)} className="h-9 w-9 rounded-md flex items-center justify-center bg-white/5 hover:bg-white/10 transition">
                  {copied ? <Check className="h-4 w-4 text-game-green" /> : <Copy className="h-4 w-4 text-white/70" />}
                </button>
              </div>
            </div>
            <button
              onClick={createDepositOrder}
              disabled={submitting}
              className="w-full font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black hover:bg-white/90 disabled:opacity-50 transition shadow-[0_0_22px_rgba(255,255,255,0.3)] flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              EINZAHLUNG STARTEN & KOPIEREN
            </button>
            <p className="text-[10px] text-white/35 mt-3 text-center">
              Order wird angelegt → Befehl im Spiel auf <b>hugosmp.net</b> ausführen → Guthaben kommt automatisch.
            </p>
          </>
        ) : (
          <>
            <div className="rounded-lg bg-black/40 border border-white/10 p-3 mb-3">
              <p className="text-[10px] font-pixel text-white/40 mb-1">EMPFÄNGER</p>
              <p className="font-mono text-sm text-white">{ign}</p>
              <p className="text-[10px] text-white/35 mt-1">Der Bot zahlt automatisch an deinen Minecraft-Account.</p>
            </div>
            <button
              onClick={requestWithdraw}
              disabled={submitting || amount > balance || amount <= 0}
              className="w-full font-pixel text-[10px] px-5 py-3 rounded-lg bg-game-green text-black hover:opacity-90 disabled:opacity-50 transition shadow-[0_0_22px_hsl(var(--game-green)/0.4)] flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {formatUsd(amount)} AUSZAHLEN
            </button>
            <p className="text-[10px] text-white/35 mt-3 text-center">
              Geld wird sofort vom Wallet abgezogen und an dich überwiesen. Bei Fehler → automatische Rückerstattung.
            </p>
          </>
        )}
      </div>

      {/* Pending orders */}
      {(pendingDeposits.length > 0 || pendingWithdraws.length > 0) && (
        <div className="glass-strong rounded-2xl p-6 border border-white/10">
          <h3 className="font-pixel text-[12px] text-white mb-4 flex items-center gap-2">
            <Clock className="h-4 w-4" /> OFFENE ORDERS
          </h3>
          <div className="space-y-2">
            {pendingDeposits.map((o) => (
              <div key={o.id} className="flex items-center gap-3 p-3 rounded-lg bg-white/5">
                <ArrowDownToLine className="h-4 w-4 text-game-green" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white">Einzahlung {formatUsd(o.amount_usd)}</p>
                  <code className="text-[10px] text-white/50 font-mono truncate block">{o.bot_command}</code>
                </div>
                <button onClick={() => copy(o.bot_command)} className="text-white/50 hover:text-white">
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            ))}
            {pendingWithdraws.map((o) => (
              <div key={o.id} className="flex items-center gap-3 p-3 rounded-lg bg-white/5">
                <ArrowUpFromLine className="h-4 w-4 text-game-red" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white">Auszahlung {formatUsd(o.amount_usd)}</p>
                  <p className="text-[10px] text-white/40">Bot überweist gleich…</p>
                </div>
                <button onClick={() => cancelOrder(o.id)} title="Stornieren & rückerstatten"
                  className="text-white/40 hover:text-game-red transition">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Transaction history */}
      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4 flex items-center gap-2">
          <Wallet className="h-4 w-4" /> WALLET-VERLAUF
        </h3>
        {txs.length === 0 ? (
          <p className="text-center text-white/40 py-8 text-sm">Noch keine Wallet-Bewegungen.</p>
        ) : (
          <div className="divide-y divide-white/5">
            {txs.map((t) => {
              const positive = Number(t.amount_usd) >= 0;
              const label =
                t.kind === "deposit" ? "Einzahlung" :
                t.kind === "withdraw_request" ? "Auszahlung" :
                t.kind === "withdraw_refund" ? "Rückerstattung" :
                t.kind === "stake" ? "Einsatz" :
                t.kind === "win" ? "Gewinn" :
                t.kind;
              return (
                <div key={t.id} className="flex items-center gap-3 py-3">
                  <div className="h-9 w-9 rounded-lg flex items-center justify-center"
                    style={{ background: positive ? "hsl(var(--game-green) / 0.15)" : "hsl(var(--game-red) / 0.15)" }}>
                    {positive
                      ? <ArrowDownToLine className="h-4 w-4" style={{ color: "hsl(var(--game-green))" }} />
                      : <ArrowUpFromLine className="h-4 w-4" style={{ color: "hsl(var(--game-red))" }} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white">{label}</p>
                    <p className="text-[10px] text-white/40">{new Date(t.created_at).toLocaleString("de-DE")}</p>
                  </div>
                  <p className="font-mono text-sm w-28 text-right" style={{ color: positive ? "hsl(var(--game-green))" : "hsl(var(--game-red))" }}>
                    {positive ? "+" : ""}{formatUsd(t.amount_usd)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
