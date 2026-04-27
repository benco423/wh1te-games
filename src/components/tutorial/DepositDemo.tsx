import { useEffect, useState } from "react";
import { Coins } from "lucide-react";

export const DepositDemo = () => {
  const [amount, setAmount] = useState(0);
  const [showCmd, setShowCmd] = useState(false);
  const [seconds, setSeconds] = useState(15 * 60);

  useEffect(() => {
    let raf: number;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const target = 5000;
      const v = Math.min(1, elapsed / 2000) * target;
      setAmount(Math.round(v));
      if (elapsed > 2200 && !showCmd) setShowCmd(true);
      if (elapsed < 2500) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [showCmd]);

  useEffect(() => {
    if (!showCmd) return;
    const i = setInterval(() => {
      setSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(i);
  }, [showCmd]);

  const mm = Math.floor(seconds / 60).toString().padStart(2, "0");
  const ss = (seconds % 60).toString().padStart(2, "0");

  return (
    <div className="space-y-3 text-left max-w-md mx-auto">
      <div className="glass rounded-xl p-4 flex items-center gap-3">
        <Coins
          className="h-8 w-8 text-game-gold shrink-0"
          style={{ filter: "drop-shadow(0 0 8px hsl(var(--game-gold)))" }}
        />
        <div className="flex-1">
          <p className="font-pixel text-[9px] text-white/55 mb-1">EINZAHLEN</p>
          <p className="font-pixel text-base text-white">
            ${amount.toFixed(2)}
          </p>
        </div>
      </div>

      {showCmd && (
        <div
          className="rounded-xl p-4 animate-fade-up"
          style={{
            background: "rgba(0, 200, 255, 0.08)",
            border: "1px solid hsl(var(--game-cyan) / 0.5)",
            boxShadow: "0 0 24px hsl(var(--game-cyan) / 0.3)",
          }}
        >
          <p className="font-pixel text-[9px] text-game-cyan mb-2">
            COMMAND IN MINECRAFT
          </p>
          <code className="font-mono text-sm text-white block break-all">
            /pay wh1tegames {amount.toLocaleString("de-DE").replace(/\./g, "")}
          </code>
        </div>
      )}

      {showCmd && (
        <div
          className="rounded-xl p-3 flex items-center justify-between animate-fade-up"
          style={{
            background: "rgba(255, 0, 0, 0.08)",
            border: "1px solid hsl(var(--game-red) / 0.5)",
          }}
        >
          <span className="font-pixel text-[9px] text-game-red">
            ⏱ ZEIT BIS ZAHLUNG
          </span>
          <span
            className="font-pixel text-sm text-white"
            style={{ textShadow: "0 0 12px hsl(var(--game-red))" }}
          >
            {mm}:{ss}
          </span>
        </div>
      )}
    </div>
  );
};
