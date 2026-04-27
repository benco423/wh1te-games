import { Link, Navigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowDownToLine, ArrowUpFromLine, Copy, Check, Loader2, Clock, X, Wallet as WalletIcon, ListOrdered } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useWallet } from "@/hooks/useWallet";
import { supabase } from "@/integrations/supabase/client";
import { formatCoins } from "@/lib/money";
import { Navbar } from "@/components/Navbar";
import { SiteBackground } from "@/components/SiteBackground";
import { CashRain } from "@/components/wallet/CashRain";
import { playSound } from "@/lib/sound";
import { toast } from "sonner";

const BOT_NAME = "wh1tegames";
const QUICK_AMOUNTS = [1000, 5000, 10000, 50000];
const COUNTDOWN_SECONDS = 15 * 60;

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

type Tab = "history" | "deposits" | "withdraws";

export default function WalletPage() {
  const { user, profile, isAdmin, signOut, loading } = useAuth();
  const { balance } = useWallet();

  const [tab, setTab] = useState<Tab>("history");
  const [mode, setMode] = useState<null | "deposit" | "withdraw">(null);
  const [amount, setAmount] = useState<number>(1000);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const [pendingDepositId, setPendingDepositId] = useState<string | null>(null);
  const [orders, setOrders] = useState<WalletOrder[]>([]);
  const [txs, setTxs] = useState<WalletTx[]>([]);
  const [cashRain, setCashRain] = useState<{ amount: number } | null>(null);
  const [successFlash, setSuccessFlash] = useState<{ amount: number; kind: "deposit" | "withdraw" } | null>(null);
  const seenTxIdsRef = useRef<Set<string>>(new Set());

  const depositCommand = useMemo(() => `/pay ${BOT_NAME} ${amount}`, [amount]);

  /* Load + realtime: orders */
  useEffect(() => {
    if (!user?.id) return;
    const load = async () => {
      const { data } = await supabase
        .from("wallet_orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      setOrders((data ?? []) as WalletOrder[]);
    };
    void load();
    const ch = supabase
      .channel(`wallet-orders-page-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "wallet_orders", filter: `user_id=eq.${user.id}` },
        () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user?.id]);

  /* Load + realtime: transactions (drives cash-rain + success flash) */
  useEffect(() => {
    if (!user?.id) return;
    const load = async (initial = false) => {
      const { data } = await supabase
        .from("wallet_transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      const list = (data ?? []) as unknown as WalletTx[];

      if (!initial) {
        const newDeposits = list.filter(
          (t) => t.kind === "deposit" && !seenTxIdsRef.current.has(t.id) && Number(t.amount_usd) > 0,
        );
        if (newDeposits.length > 0) {
          const total = newDeposits.reduce((s, t) => s + Number(t.amount_usd), 0);
          playSound("open");
          setCashRain({ amount: total });
          setSuccessFlash({ amount: total, kind: "deposit" });
          setPendingDepositId(null);
          setMode(null);
          setTimeout(() => setSuccessFlash(null), 6000);
        }
      }
      list.forEach((t) => seenTxIdsRef.current.add(t.id));
      setTxs(list);
    };
    void load(true);
    const ch = supabase
      .channel(`wallet-tx-page-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "wallet_transactions", filter: `user_id=eq.${user.id}` },
        () => void load(false))
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user?.id]);

  /* Countdown timer for active deposit */
  useEffect(() => {
    if (!pendingDepositId) return;
    setSecondsLeft(COUNTDOWN_SECONDS);
    const t = setInterval(() => setSecondsLeft((s) => {
      if (s <= 1) {
        setPendingDepositId(null);
        setMode(null);
        toast.error("Zeit abgelaufen. Bitte neu starten.");
        return 0;
      }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [pendingDepositId]);

  /* Watch for completed withdraw orders → success flash */
  useEffect(() => {
    const completed = orders.find(
      (o) => o.kind === "withdraw" && o.status === "completed" && o.completed_at &&
        Date.now() - new Date(o.completed_at).getTime() < 5000,
    );
    if (completed && (!successFlash || successFlash.kind !== "withdraw")) {
      setSuccessFlash({ amount: Number(completed.amount_usd), kind: "withdraw" });
      playSound("open");
      setTimeout(() => setSuccessFlash(null), 6000);
    }
  }, [orders, successFlash]);

  const copy = async (txt: string) => {
    await navigator.clipboard.writeText(txt);
    setCopied(true);
    playSound("click");
    toast.success("Befehl kopiert!");
    setTimeout(() => setCopied(false), 1500);
  };

  const startDeposit = async () => {
    if (!user?.id) return;
    if (amount < 1000) { toast.error("Mindestens 1.000 Coins"); return; }
    setSubmitting(true);
    const token = Math.random().toString(36).slice(2, 8).toUpperCase();
    const { data, error } = await supabase.from("wallet_orders").insert({
      user_id: user.id,
      kind: "deposit",
      amount_usd: amount,
      short_token: token,
      bot_command: depositCommand,
      expires_at: new Date(Date.now() + COUNTDOWN_SECONDS * 1000).toISOString(),
    }).select("id").single();
    setSubmitting(false);
    if (error || !data) { toast.error("Fehler: " + (error?.message ?? "")); return; }
    setPendingDepositId(data.id);
    void copy(depositCommand);
    toast.success("Befehl kopiert — jetzt im Spiel ausführen!");
  };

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
    toast.success("Auszahlung beantragt — Bot überweist gleich");
    setMode(null);
    playSound("open");
  };

  const cancelWithdraw = async (id: string) => {
    const { error } = await supabase.rpc("cancel_withdraw_order", { p_order_id: id, p_reason: "user_cancelled" });
    if (error) { toast.error("Fehler: " + error.message); return; }
    toast.success("Storniert — Geld zurückerstattet");
  };

  const cancelPendingDeposit = () => {
    if (pendingDepositId) {
      void supabase.from("wallet_orders").update({ status: "cancelled", completed_at: new Date().toISOString() }).eq("id", pendingDepositId);
    }
    setPendingDepositId(null);
    setMode(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-white/60" />
      </div>
    );
  }
  if (!user || !profile) return <Navigate to="/" replace />;

  const depositTxs = txs.filter((t) => t.kind === "deposit");
  const withdrawTxs = txs.filter((t) => t.kind === "withdraw" || t.kind === "withdraw_request" || t.kind === "withdraw_refund");
  const pendingDeposits = orders.filter((o) => o.kind === "deposit" && o.status === "pending");
  const pendingWithdraws = orders.filter((o) => o.kind === "withdraw" && o.status === "pending");
  const visibleList: WalletTx[] = tab === "deposits" ? depositTxs : tab === "withdraws" ? withdrawTxs : txs;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="relative min-h-screen">
      <SiteBackground />
      <Navbar onLogin={() => undefined} profile={profile} isAdmin={isAdmin} onSignOut={signOut} />
      {cashRain && <CashRain amount={cashRain.amount} onDone={() => setCashRain(null)} />}

      <main className="container mx-auto px-4 pt-24 pb-16 relative z-10 max-w-4xl">
        <Link to="/dashboard" className="inline-flex items-center gap-2 text-white/60 hover:text-white text-sm mb-6 transition">
          <ArrowLeft className="h-4 w-4" /> Zurück zum Dashboard
        </Link>

        {/* BIG BALANCE */}
        <div className="glass-strong rounded-2xl p-8 border border-white/10 text-center"
          style={{ boxShadow: "0 0 40px hsl(var(--game-gold) / 0.30)" }}>
          <div className="flex items-center justify-center gap-3 text-white/60 text-xs font-pixel mb-4">
            <span>💎</span> KONTOSTAND
          </div>
          <p className="font-pixel text-4xl md:text-5xl text-glow-sm" style={{ color: "hsl(var(--game-gold))" }}>
            {formatCoins(balance)}
          </p>
        </div>

        {/* ACTION BUTTONS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
          <button
            onClick={() => { setMode("deposit"); playSound("click"); }}
            className="font-pixel text-[12px] min-h-[64px] rounded-xl bg-game-green text-black hover:opacity-90 transition flex items-center justify-center gap-3"
            style={{ boxShadow: "0 0 30px hsl(var(--game-green) / 0.5)" }}
          >
            <ArrowDownToLine className="h-5 w-5" /> 📥 EINZAHLEN
          </button>
          <button
            onClick={() => { setMode("withdraw"); playSound("click"); }}
            className="font-pixel text-[12px] min-h-[64px] rounded-xl bg-white text-black hover:bg-white/90 transition flex items-center justify-center gap-3"
            style={{ boxShadow: "0 0 30px rgba(255,255,255,0.4)" }}
          >
            <ArrowUpFromLine className="h-5 w-5" /> 📤 AUSZAHLEN
          </button>
        </div>

        {/* SUCCESS FLASH */}
        {successFlash && (
          <div className="mt-6 rounded-xl p-5 border-2 animate-fade-up text-center"
            style={{
              background: "hsl(var(--game-green) / 0.15)",
              borderColor: "hsl(var(--game-green))",
              boxShadow: "0 0 40px hsl(var(--game-green) / 0.55)",
            }}>
            <p className="font-pixel text-[11px] text-game-green mb-1">
              {successFlash.kind === "deposit" ? "✅ EINZAHLUNG BESTÄTIGT" : "✅ AUSZAHLUNG ERFOLGREICH"}
            </p>
            <p className="font-pixel text-3xl text-white text-glow-sm">
              {successFlash.kind === "deposit" ? "+" : "-"}{formatCoins(successFlash.amount)}
            </p>
          </div>
        )}

        {/* DEPOSIT FLOW */}
        {mode === "deposit" && !pendingDepositId && (
          <DepositForm
            amount={amount}
            setAmount={setAmount}
            depositCommand={depositCommand}
            copied={copied}
            copy={copy}
            startDeposit={startDeposit}
            submitting={submitting}
            onClose={() => setMode(null)}
          />
        )}
        {pendingDepositId && (
          <DepositWaiting
            command={depositCommand}
            secondsLeft={secondsLeft}
            mm={mm}
            ss={ss}
            cancel={cancelPendingDeposit}
            copy={copy}
          />
        )}

        {/* WITHDRAW FLOW */}
        {mode === "withdraw" && (
          <WithdrawForm
            amount={amount}
            setAmount={setAmount}
            balance={balance}
            ign={profile.minecraft_ign}
            requestWithdraw={requestWithdraw}
            submitting={submitting}
            onClose={() => setMode(null)}
          />
        )}

        {/* PENDING WITHDRAW orders */}
        {pendingWithdraws.length > 0 && (
          <div className="glass-strong rounded-2xl p-6 border border-white/10 mt-6">
            <h3 className="font-pixel text-[11px] text-white mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4" /> AUSZAHLUNGEN IN BEARBEITUNG
            </h3>
            <div className="space-y-2">
              {pendingWithdraws.map((o) => (
                <div key={o.id} className="flex items-center gap-3 p-3 rounded-lg bg-white/5">
                  <ArrowUpFromLine className="h-4 w-4 text-game-red" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white">{formatCoins(o.amount_usd)}</p>
                    <p className="text-[11px] text-white/50">⏳ Bot überweist dir gleich an deine IGN…</p>
                  </div>
                  <button onClick={() => cancelWithdraw(o.id)} title="Stornieren & rückerstatten"
                    className="text-white/40 hover:text-game-red transition">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TABS */}
        <div className="mt-8">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10 max-w-xl">
            <TabBtn active={tab === "history"} onClick={() => setTab("history")} icon={<ListOrdered className="h-3.5 w-3.5" />} label="📋 Verlauf" />
            <TabBtn active={tab === "deposits"} onClick={() => setTab("deposits")} icon={<ArrowDownToLine className="h-3.5 w-3.5" />} label="📥 Einzahlungen" />
            <TabBtn active={tab === "withdraws"} onClick={() => setTab("withdraws")} icon={<ArrowUpFromLine className="h-3.5 w-3.5" />} label="📤 Auszahlungen" />
          </div>

          <div className="glass-strong rounded-2xl p-6 border border-white/10 mt-4">
            {visibleList.length === 0 ? (
              <p className="text-center text-white/40 py-10 text-sm">Noch keine Bewegungen.</p>
            ) : (
              <div className="divide-y divide-white/5">
                {visibleList.map((t) => <TxRow key={t.id} tx={t} />)}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

/* ============== Sub-components ============== */

function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button onClick={() => { playSound("click"); onClick(); }}
      className={`flex-1 font-pixel text-[10px] px-3 py-2.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
        active ? "bg-white text-black" : "text-white/60 hover:text-white"
      }`}>
      {icon}{label}
    </button>
  );
}

function TxRow({ tx }: { tx: WalletTx }) {
  const positive = Number(tx.amount_usd) >= 0;
  const label =
    tx.kind === "deposit" ? "Einzahlung" :
    tx.kind === "withdraw" ? "Auszahlung" :
    tx.kind === "withdraw_request" ? "Auszahlung" :
    tx.kind === "withdraw_refund" ? "Rückerstattung" :
    tx.kind === "stake" ? "Einsatz" :
    tx.kind === "win" ? "Gewinn" :
    tx.kind === "adjustment" ? "Korrektur" :
    tx.kind;

  const status =
    tx.kind === "withdraw_refund" || (tx.meta as any)?.refund ? { txt: "Rückerstattet", cls: "bg-white/10 text-white/70" } :
    positive ? { txt: "Abgeschlossen", cls: "bg-game-green/15 text-game-green" } :
    { txt: "Abgeschlossen", cls: "bg-white/10 text-white/60" };

  return (
    <div className="flex items-center gap-3 py-3">
      <div className="h-9 w-9 rounded-lg flex items-center justify-center"
        style={{ background: positive ? "hsl(var(--game-green) / 0.15)" : "hsl(var(--game-red) / 0.15)" }}>
        {positive
          ? <ArrowDownToLine className="h-4 w-4" style={{ color: "hsl(var(--game-green))" }} />
          : <ArrowUpFromLine className="h-4 w-4" style={{ color: "hsl(var(--game-red))" }} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-white">{label}</p>
        <p className="text-[10px] text-white/40">
          {new Date(tx.created_at).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
          <span className="mx-2">●</span>
          <span className={`px-1.5 py-0.5 rounded ${status.cls}`}>{status.txt}</span>
        </p>
      </div>
      <p className="font-mono text-sm w-32 text-right font-bold"
        style={{
          color: positive ? "hsl(var(--game-green))" : "hsl(var(--game-red))",
          textShadow: positive ? "0 0 10px hsl(var(--game-green) / 0.6)" : "0 0 10px hsl(var(--game-red) / 0.6)",
        }}>
        {positive ? "+" : ""}{formatCoins(tx.amount_usd)}
      </p>
    </div>
  );
}

function AmountInput({ amount, setAmount }: { amount: number; setAmount: (n: number) => void }) {
  return (
    <>
      <input
        type="number"
        min={1000}
        step={1}
        value={amount}
        onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
        className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white font-mono text-lg"
        placeholder="Betrag in Coins"
      />
      <div className="grid grid-cols-4 gap-2 mt-3">
        {QUICK_AMOUNTS.map((v) => (
          <button key={v} onClick={() => { setAmount(v); playSound("click"); }}
            className="font-pixel text-[10px] py-2 rounded-lg bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition">
            {v.toLocaleString("de-DE")}
          </button>
        ))}
      </div>
    </>
  );
}

function DepositForm({ amount, setAmount, depositCommand, copied, copy, startDeposit, submitting, onClose }: {
  amount: number; setAmount: (n: number) => void; depositCommand: string;
  copied: boolean; copy: (t: string) => void; startDeposit: () => void; submitting: boolean; onClose: () => void;
}) {
  return (
    <div className="glass-strong rounded-2xl p-6 border-2 mt-6 animate-fade-up"
      style={{ borderColor: "hsl(var(--game-green) / 0.5)", boxShadow: "0 0 40px hsl(var(--game-green) / 0.3)" }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-pixel text-[12px] text-white flex items-center gap-2">
          <ArrowDownToLine className="h-4 w-4 text-game-green" /> EINZAHLEN
        </h3>
        <button onClick={onClose} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
      </div>

      <p className="font-pixel text-[10px] text-white/60 mb-2">SCHRITT 1 — BETRAG WÄHLEN (min 1.000)</p>
      <AmountInput amount={amount} setAmount={setAmount} />

      <p className="font-pixel text-[10px] text-white/60 mt-5 mb-2">SCHRITT 2 — BEFEHL IM SPIEL AUSFÜHREN</p>
      <div className="rounded-lg bg-black/40 border border-white/10 p-3 flex items-center gap-2">
        <code className="flex-1 font-mono text-base text-game-cyan break-all">{depositCommand}</code>
        <button onClick={() => copy(depositCommand)} className="h-10 w-10 rounded-md flex items-center justify-center bg-white/5 hover:bg-white/10 transition">
          {copied ? <Check className="h-4 w-4 text-game-green" /> : <Copy className="h-4 w-4 text-white/70" />}
        </button>
      </div>

      <button onClick={startDeposit} disabled={submitting || amount < 1000}
        className="mt-5 w-full font-pixel text-[12px] min-h-[56px] rounded-xl bg-game-green text-black hover:opacity-90 disabled:opacity-50 transition flex items-center justify-center gap-2"
        style={{ boxShadow: "0 0 30px hsl(var(--game-green) / 0.5)" }}>
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        KOPIEREN & WARTEN
      </button>
    </div>
  );
}

function DepositWaiting({ command, secondsLeft, mm, ss, cancel, copy }: {
  command: string; secondsLeft: number; mm: string; ss: string; cancel: () => void; copy: (t: string) => void;
}) {
  const pct = Math.max(0, Math.min(1, secondsLeft / COUNTDOWN_SECONDS));
  const ringColor = pct > 0.5 ? "hsl(var(--game-green))" : pct > 0.25 ? "hsl(var(--game-gold))" : "hsl(var(--game-red))";
  const dash = 2 * Math.PI * 70;
  const offset = dash * (1 - pct);

  return (
    <div className="glass-strong rounded-2xl p-6 border-2 mt-6 animate-fade-up"
      style={{ borderColor: ringColor, boxShadow: `0 0 40px ${ringColor}55` }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-pixel text-[12px] text-white">⏳ WARTE AUF EINZAHLUNG</h3>
        <button onClick={cancel} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
      </div>

      <div className="flex flex-col items-center">
        <svg width={160} height={160} className="mb-4">
          <circle cx={80} cy={80} r={70} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={8} />
          <circle cx={80} cy={80} r={70} fill="none" stroke={ringColor} strokeWidth={8}
            strokeDasharray={dash} strokeDashoffset={offset} strokeLinecap="round"
            transform="rotate(-90 80 80)"
            style={{ transition: "stroke-dashoffset 1s linear, stroke 0.5s ease" }} />
          <text x={80} y={88} textAnchor="middle" fill="white" className="font-pixel" fontSize={20}>
            {mm}:{ss}
          </text>
        </svg>
        <p className="text-white/70 text-sm mb-3">Führe diesen Befehl auf <b>hugosmp.net</b> aus:</p>
        <div className="rounded-lg bg-black/40 border border-white/10 p-3 flex items-center gap-2 w-full">
          <code className="flex-1 font-mono text-base text-game-cyan break-all">{command}</code>
          <button onClick={() => copy(command)} className="h-10 w-10 rounded-md flex items-center justify-center bg-white/5 hover:bg-white/10 transition">
            <Copy className="h-4 w-4 text-white/70" />
          </button>
        </div>
        <p className="text-[11px] text-white/50 mt-3 flex items-center gap-2">
          <Loader2 className="h-3 w-3 animate-spin" /> Sobald du bezahlst, erscheint hier sofort die Bestätigung — kein Reload nötig.
        </p>
      </div>
    </div>
  );
}

function WithdrawForm({ amount, setAmount, balance, ign, requestWithdraw, submitting, onClose }: {
  amount: number; setAmount: (n: number) => void; balance: number; ign: string;
  requestWithdraw: () => void; submitting: boolean; onClose: () => void;
}) {
  return (
    <div className="glass-strong rounded-2xl p-6 border-2 mt-6 animate-fade-up"
      style={{ borderColor: "rgba(255,255,255,0.4)", boxShadow: "0 0 40px rgba(255,255,255,0.2)" }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-pixel text-[12px] text-white flex items-center gap-2">
          <ArrowUpFromLine className="h-4 w-4" /> AUSZAHLEN
        </h3>
        <button onClick={onClose} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
      </div>

      <div className="rounded-lg bg-black/40 border border-white/10 p-3 mb-4">
        <p className="text-[10px] font-pixel text-white/40 mb-1">DEIN KONTOSTAND</p>
        <p className="font-pixel text-xl text-white">{formatCoins(balance)}</p>
      </div>

      <p className="font-pixel text-[10px] text-white/60 mb-2">BETRAG</p>
      <AmountInput amount={amount} setAmount={setAmount} />

      <div className="rounded-lg bg-black/40 border border-white/10 p-3 mt-4 mb-4">
        <p className="text-[10px] font-pixel text-white/40 mb-1">EMPFÄNGER (MINECRAFT IGN)</p>
        <p className="font-mono text-sm text-white">{ign}</p>
      </div>

      <button onClick={requestWithdraw} disabled={submitting || amount > balance || amount <= 0}
        className="w-full font-pixel text-[12px] min-h-[56px] rounded-xl bg-white text-black hover:bg-white/90 disabled:opacity-50 transition flex items-center justify-center gap-2"
        style={{ boxShadow: "0 0 30px rgba(255,255,255,0.4)" }}>
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        AUSZAHLEN
      </button>
      <p className="text-[10px] text-white/40 mt-3 text-center">
        Geld wird sofort vom Konto abgezogen. Bei Fehler: automatische Rückerstattung.
      </p>
    </div>
  );
}
