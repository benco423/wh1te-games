import { useEffect, useState } from "react";
import { Plus, Users, Swords, Trophy } from "lucide-react";

const phases = [
  { icon: Plus, label: "LOBBY ERSTELLEN", color: "var(--game-cyan)" },
  { icon: Users, label: "GEGNER TRITT BEI", color: "var(--game-purple)" },
  { icon: Swords, label: "SPIEL LÄUFT", color: "var(--game-pink)" },
  { icon: Trophy, label: "DU GEWINNST!", color: "var(--game-gold)" },
];

export const GameplayDemo = () => {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const i = setInterval(() => {
      setPhase((p) => (p + 1) % phases.length);
    }, 1800);
    return () => clearInterval(i);
  }, []);

  return (
    <div className="max-w-md mx-auto">
      <div className="grid grid-cols-4 gap-2 mb-4">
        {phases.map((p, idx) => {
          const Icon = p.icon;
          const active = idx === phase;
          return (
            <div
              key={idx}
              className="flex flex-col items-center gap-2 transition-all duration-500"
              style={{
                opacity: active ? 1 : 0.3,
                transform: active ? "scale(1.08)" : "scale(1)",
              }}
            >
              <div
                className="h-12 w-12 rounded-xl flex items-center justify-center transition-all"
                style={{
                  background: active
                    ? `hsl(${p.color} / 0.18)`
                    : "rgba(255,255,255,0.05)",
                  border: `1px solid hsl(${p.color} / ${active ? 0.6 : 0.2})`,
                  boxShadow: active
                    ? `0 0 20px hsl(${p.color} / 0.5)`
                    : "none",
                }}
              >
                <Icon
                  className="h-5 w-5"
                  style={{ color: `hsl(${p.color})` }}
                />
              </div>
              <p
                className="font-pixel text-[7px] text-center leading-tight h-6"
                style={{ color: active ? `hsl(${p.color})` : "rgba(255,255,255,0.4)" }}
              >
                {p.label}
              </p>
            </div>
          );
        })}
      </div>

      {/* Animated detail per phase */}
      <div
        key={phase}
        className="glass rounded-xl p-4 min-h-[80px] flex items-center justify-center animate-fade-up"
      >
        {phase === 0 && (
          <p className="text-sm text-white/80">
            Einsatz wählen: <b className="text-game-cyan">Custom $-Einsatz</b>
          </p>
        )}
        {phase === 1 && (
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded bg-white/10" />
            <span className="font-pixel text-xs text-game-purple">VS</span>
            <div className="h-10 w-10 rounded bg-white/10" />
          </div>
        )}
        {phase === 2 && (
          <div className="grid grid-cols-3 gap-1">
            {["X", "", "O", "", "X", "", "", "", ""].map((v, i) => (
              <div
                key={i}
                className="h-7 w-7 rounded bg-white/10 flex items-center justify-center font-pixel text-[10px]"
                style={{
                  color: v === "X" ? "hsl(var(--game-cyan))" : "hsl(var(--game-pink))",
                }}
              >
                {v}
              </div>
            ))}
          </div>
        )}
        {phase === 3 && (
          <div className="text-center">
            <p
              className="font-pixel text-base"
              style={{
                color: "hsl(var(--game-gold))",
                textShadow: "0 0 14px hsl(var(--game-gold))",
              }}
            >
              + $19.00
            </p>
            <p className="text-[10px] text-white/50 mt-1">(nach 5% Gebühr)</p>
          </div>
        )}
      </div>
    </div>
  );
};
