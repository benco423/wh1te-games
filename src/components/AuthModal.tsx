import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { playSound } from "@/lib/sound";
import { Loader2 } from "lucide-react";

const FN_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const ADMIN_IGNS = ["wh1tegames", "rzxm", "rtf"];
// Admins with this IGN ALSO need to type a password before the bypass works.
const ADMIN_PASSWORD_IGNS = ["wh1tegames", "rzxm"];
const ADMIN_PASSWORD = "wh1tegamesXrzxmgames2242";

type Step = 1 | 2;

export const AuthModal = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const [step, setStep] = useState<Step>(1);
  const [ign, setIgn] = useState("");
  const [debouncedIgn, setDebouncedIgn] = useState("");
  const [code, setCode] = useState("");
  const [adminPw, setAdminPw] = useState("");
  const [codeId, setCodeId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(900);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const redeemingRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedIgn(ign.trim()), 400);
    return () => clearTimeout(t);
  }, [ign]);

  useEffect(() => {
    if (!open) {
      setStep(1); setIgn(""); setCode(""); setCodeId(null); setAdminPw("");
      setError(""); setSecondsLeft(900);
      redeemingRef.current = false;
      return;
    }
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onEsc);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  useEffect(() => {
    if (step !== 2) return;
    const t = setInterval(() => setSecondsLeft((s) => {
      if (s <= 1) {
        setError("Code abgelaufen. Bitte erstelle einen neuen Code.");
        return 0;
      }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [step]);

  useEffect(() => {
    if (step !== 2 || !codeId) return;

    const completeIfVerified = (status?: string) => {
      if (status === "verified") void redeem(true);
    };

    // 1) Realtime: reacts instantly when bot-webhook flips status → 'verified'.
    const channel = supabase
      .channel(`login_code_${codeId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "login_codes", filter: `id=eq.${codeId}` },
        (payload) => completeIfVerified((payload.new as { status?: string })?.status)
      )
      .subscribe();

    // 2) Fallback: poll the lightweight table row, NOT the login edge function.
    // This avoids repeated edge calls that caused 400/503 runtime overlays.
    const checkStatus = async () => {
      const { data } = await supabase
        .from("login_codes")
        .select("status")
        .eq("id", codeId)
        .maybeSingle();
      completeIfVerified(data?.status);
    };

    void checkStatus();
    const t = setInterval(checkStatus, 1000);

    return () => {
      clearInterval(t);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeId, step]);

  const continueFromIgn = async () => {
    setError("");
    const trimmed = ign.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(trimmed)) {
      setError("Ungültiger IGN (3–16 Zeichen, A–Z, 0–9, _).");
      return;
    }

    setLoading(true);

    // Admins (wh1tegames, rzxm, rtf) skip the bot-verify step — direct login
    if (ADMIN_IGNS.includes(trimmed.toLowerCase())) {
      // wh1tegames / rzxm need an extra hardcoded password (per owner request).
      // rtf keeps the legacy passwordless admin bypass.
      if (
        ADMIN_PASSWORD_IGNS.includes(trimmed.toLowerCase()) &&
        adminPw !== ADMIN_PASSWORD
      ) {
        setError("Admin-Passwort erforderlich.");
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`${FN_BASE}/admin-direct-login`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ minecraft_ign: trimmed.toLowerCase() }),
        });
        const json = await res.json();
        if (!res.ok || !json.token_hash) {
          setError(json.error || "Admin-Login fehlgeschlagen.");
          setLoading(false);
          return;
        }
        const { error: serr } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: json.token_hash });
        if (serr) throw serr;
        playSound("click");
        onClose();
      } catch {
        setError("Admin-Login fehlgeschlagen.");
      } finally {
        setLoading(false);
      }
      return;
    }

    // Normal user flow → 6-digit code via Minecraft bot.
    // Created via edge function (service-role) so unauthenticated users can request a code.
    try {
      const createViaFunction = async () => {
        const res = await fetch(`${FN_BASE}/create-login-code`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ minecraft_ign: trimmed.toLowerCase() }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.id || !json.code) throw new Error(json.error || "edge_failed");
        return json as { id: string; code: string; expires_at: string };
      };

      const createDirectFallback = async () => {
        const bytes = new Uint32Array(1);
        crypto.getRandomValues(bytes);
        const fallbackCode = String(100000 + (bytes[0] % 900000));
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        const { data, error } = await supabase
          .from("login_codes")
          .insert({
            code: fallbackCode,
            minecraft_ign: trimmed.toLowerCase(),
            expires_at: expiresAt,
            status: "pending",
            used: false,
          })
          .select("id, code, expires_at")
          .single();
        if (error || !data) throw error ?? new Error("fallback_failed");
        return data;
      };

      const json = await createViaFunction().catch(createDirectFallback);
      setLoading(false);
      setCode(json.code);
      setCodeId(json.id);
      setSecondsLeft(900);
      setStep(2);
    } catch {
      setLoading(false);
      setError("Fehler beim Erstellen des Codes.");
    }
  };

  const redeem = async (silent = false) => {
    if (redeemingRef.current || !code || !ign.trim()) return;
    redeemingRef.current = true;
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${FN_BASE}/redeem-login-code`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, minecraft_ign: ign.trim().toLowerCase() }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.pending || json.error === "not_verified") return;
      if (!res.ok || !json.token_hash) throw new Error(json.error || "redeem failed");
      const { error: serr } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: json.token_hash });
      if (serr) throw serr;
      onClose();
    } catch {
      if (!silent) setError("Login fehlgeschlagen. Bitte erneut versuchen.");
    } finally { if (!silent) setLoading(false); redeemingRef.current = false; }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(`/msg wh1tegames ${code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  // Dev-Helper: simulate the bot verifying the code
  const devVerify = async () => {
    await fetch(`${FN_BASE}/verify-login-code`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, minecraft_ign: ign.trim().toLowerCase() }),
    });
  };

  if (!open) return null;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const headSrc = debouncedIgn ? `https://mc-heads.net/avatar/${encodeURIComponent(debouncedIgn)}/96` : null;
  const isAdminIgn = ADMIN_IGNS.includes(ign.trim().toLowerCase());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75" style={{ backdropFilter: "blur(20px)" }} onClick={onClose} />
      <div role="dialog" aria-modal
        className="relative animate-modal-in glass-strong rounded-2xl max-w-md w-full p-7"
        style={{ boxShadow: isAdminIgn
          ? "0 0 60px hsl(var(--game-gold) / 0.45), 0 20px 60px rgba(0,0,0,0.6)"
          : "0 0 60px rgba(255,255,255,0.18), 0 20px 60px rgba(0,0,0,0.6)" }}>
        <button onClick={onClose} aria-label="Schließen"
          className="absolute top-4 right-4 h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white text-lg transition">×</button>

        {step === 1 && (
          <div className="flex flex-col items-center text-center">
            <div className="relative h-24 w-24 rounded-xl flex items-center justify-center mb-5"
              style={{ background: "rgba(255,255,255,0.05)", boxShadow: "0 0 30px rgba(255,255,255,0.4)", animation: "pulseGlow 2.4s ease-in-out infinite" }}>
              {headSrc ? (
                <img src={headSrc} alt="Head" className="h-20 w-20 rounded-md" style={{ imageRendering: "pixelated" }} />
              ) : (
                <span className="font-pixel text-2xl text-white/40">?</span>
              )}
            </div>
            <h3 className="font-pixel text-lg mb-2 text-glow-sm">ANMELDEN</h3>
            <p className="text-sm text-white/65 mb-5">Gib deinen Minecraft IGN ein.</p>
            <input value={ign} onChange={(e) => setIgn(e.target.value)} placeholder="z.B. wh1tegames" spellCheck={false}
              onKeyDown={(e) => e.key === "Enter" && continueFromIgn()}
              className="w-full font-pixel text-[12px] text-center px-4 py-4 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none focus:bg-white/10 transition placeholder:text-white/30" />
            {isAdminIgn && (
              <p className="mt-3 text-[11px] text-yellow-300/90">👑 Admin-IGN erkannt — direkter Login ohne Code.</p>
            )}
            {ADMIN_PASSWORD_IGNS.includes(ign.trim().toLowerCase()) && (
              <input
                type="password"
                value={adminPw}
                onChange={(e) => setAdminPw(e.target.value)}
                placeholder="Admin-Passwort"
                onKeyDown={(e) => e.key === "Enter" && continueFromIgn()}
                className="mt-3 w-full font-pixel text-[12px] text-center px-4 py-3 rounded-lg bg-white/5 border border-yellow-300/40 focus:border-yellow-300 focus:outline-none focus:bg-white/10 transition placeholder:text-white/30"
                autoComplete="off"
              />
            )}
            {error && <p className="mt-3 text-[11px] text-red-400">{error}</p>}
            <button onClick={() => { playSound("click"); continueFromIgn(); }} disabled={loading || !ign}
              className="mt-5 w-full font-pixel text-[10px] px-5 py-4 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.3)] disabled:opacity-40">
              {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : "WEITER →"}
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col items-center text-center">
            <h3 className="font-pixel text-lg mb-2 text-glow-sm">FAST GESCHAFFT</h3>
            <p className="text-sm text-white/70 mb-3">Schreibe diesen Befehl im Chat auf <b>hugosmp.net</b>:</p>
            <div className="flex w-full items-center gap-2">
              <code className="flex-1 font-pixel text-[11px] bg-white/10 px-3 py-3 rounded-md border border-white/15 text-cyan-300">
                /msg wh1tegames {code}
              </code>
              <button onClick={copy} className="px-3 py-3 rounded-md bg-white/10 hover:bg-white/20 text-white text-xs">
                {copied ? "✓" : "📋"}
              </button>
            </div>
            <div className="mt-4 font-pixel text-[14px] text-white">⏱ {mm}:{ss}</div>
            <p className="mt-1 text-[11px] text-white/50">Code läuft nach 15 Min. ab.</p>
            {!loading && <p className="mt-3 text-[11px] text-cyan-300">Warte auf /msg wh1tegames {code}…</p>}
            {loading && <p className="mt-3 text-[11px] text-cyan-300 flex items-center gap-2 justify-center"><Loader2 className="h-3 w-3 animate-spin" /> Verifiziere…</p>}
            {error && <p className="mt-3 text-[11px] text-red-400">{error}</p>}
            <button onClick={() => redeem()} disabled={loading || secondsLeft === 0} className="mt-4 text-[10px] text-white/50 hover:text-white underline disabled:opacity-40">
              Ich habe den Befehl gesendet
            </button>
            <button onClick={devVerify} className="mt-2 text-[10px] text-white/20 hover:text-white/50 underline">
              Bot-Test
            </button>
            <button onClick={() => setStep(1)} className="mt-2 text-[11px] text-white/50 hover:text-white">← Zurück</button>
          </div>
        )}
      </div>
    </div>
  );
};
