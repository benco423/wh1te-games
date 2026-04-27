import { useEffect, useState } from "react";
import { DollarSign, Coins } from "lucide-react";

/**
 * Fullscreen "cash rain" celebration overlay.
 * Renders for ~2.5s then auto-cleans up via onDone.
 */
export function CashRain({ amount, onDone }: { amount: number; onDone: () => void }) {
  const [bills] = useState(() =>
    Array.from({ length: 28 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 600,
      duration: 1800 + Math.random() * 900,
      rotate: -180 + Math.random() * 360,
      size: 28 + Math.random() * 26,
      kind: Math.random() > 0.45 ? ("bill" as const) : ("coin" as const),
      drift: -40 + Math.random() * 80,
    }))
  );

  useEffect(() => {
    const t = setTimeout(onDone, 2900);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className="fixed inset-0 z-[100] pointer-events-none overflow-hidden">
      {/* Center burst */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="font-pixel text-center animate-cash-pop">
          <p
            className="text-5xl md:text-6xl"
            style={{
              color: "hsl(var(--game-green))",
              textShadow:
                "0 0 30px hsl(var(--game-green)), 0 0 60px hsl(var(--game-green) / 0.7)",
            }}
          >
            +${amount.toFixed(2)}
          </p>
          <p className="mt-2 text-[12px] tracking-widest text-white/85">EINZAHLUNG ERHALTEN</p>
        </div>
      </div>

      {/* Falling bills + coins */}
      {bills.map((b) => (
        <div
          key={b.id}
          className="absolute top-[-12%]"
          style={{
            left: `${b.left}%`,
            animation: `cash-fall ${b.duration}ms linear ${b.delay}ms forwards`,
            ["--drift" as never]: `${b.drift}px`,
            ["--rot" as never]: `${b.rotate}deg`,
          }}
        >
          {b.kind === "bill" ? (
            <div
              className="rounded-md flex items-center justify-center font-pixel text-black"
              style={{
                width: b.size * 1.6,
                height: b.size,
                background:
                  "linear-gradient(135deg, hsl(140 70% 55%), hsl(150 80% 35%))",
                boxShadow:
                  "0 0 16px hsl(var(--game-green) / 0.7), inset 0 0 6px rgba(0,0,0,0.25)",
                border: "1px solid hsl(140 60% 25%)",
              }}
            >
              <DollarSign className="h-4 w-4" strokeWidth={3} />
            </div>
          ) : (
            <div
              className="rounded-full flex items-center justify-center"
              style={{
                width: b.size * 0.85,
                height: b.size * 0.85,
                background: "radial-gradient(circle at 30% 30%, #ffe27a, #d4a017)",
                boxShadow: "0 0 14px hsl(45 100% 60% / 0.8), inset 0 -2px 3px rgba(0,0,0,0.4)",
                border: "1px solid hsl(40 70% 35%)",
              }}
            >
              <Coins className="h-3.5 w-3.5 text-amber-900" strokeWidth={3} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
