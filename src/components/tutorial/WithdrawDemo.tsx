import { useEffect, useState } from "react";
import { Coins, ArrowRight } from "lucide-react";

export const WithdrawDemo = () => {
  const [balance, setBalance] = useState(12500);
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setStage(1), 500);
    const t2 = setTimeout(() => setStage(2), 1800);
    const t3 = setTimeout(() => {
      setBalance(7500);
      setStage(3);
    }, 2600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div className="space-y-3 text-left max-w-md mx-auto">
      <div className="glass rounded-xl p-4 flex items-center gap-3">
        <Coins
          className="h-8 w-8 text-game-gold shrink-0"
          style={{ filter: "drop-shadow(0 0 8px hsl(var(--game-gold)))" }}
        />
        <div className="flex-1">
          <p className="font-pixel text-[9px] text-white/55 mb-1">
            DEIN KONTOSTAND
          </p>
          <p
            className="font-pixel text-base text-white transition-all"
            style={{
              color: stage >= 3 ? "hsl(var(--game-red))" : "white",
            }}
          >
            ${balance.toFixed(2)}
          </p>
        </div>
      </div>

      {stage >= 1 && (
        <div className="glass rounded-xl p-4 animate-fade-up">
          <p className="font-pixel text-[9px] text-white/55 mb-2">
            AUSZAHLEN BETRAG
          </p>
          <p className="font-pixel text-lg text-game-green">$50.00</p>
        </div>
      )}

      {stage >= 2 && (
        <div className="flex items-center justify-center gap-3 py-2 animate-fade-up">
          <div className="font-pixel text-[10px] text-white/70">WEBSITE</div>
          <ArrowRight
            className="h-5 w-5 text-game-green animate-pulse"
            style={{ filter: "drop-shadow(0 0 8px hsl(var(--game-green)))" }}
          />
          <div className="font-pixel text-[10px] text-game-green text-glow-sm">
            MINECRAFT BOT
          </div>
        </div>
      )}

      {stage >= 3 && (
        <div
          className="rounded-xl p-3 text-center animate-fade-up"
          style={{
            background: "hsl(var(--game-green) / 0.12)",
            border: "1px solid hsl(var(--game-green) / 0.5)",
          }}
        >
          <p className="font-pixel text-[10px] text-game-green">
            ✓ AUSGEZAHLT IN ~30s
          </p>
        </div>
      )}
    </div>
  );
};
