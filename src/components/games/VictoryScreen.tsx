import { useEffect, useState } from "react";
import { formatCoins } from "@/lib/money";
import { playSound } from "@/lib/sound";

interface Props {
  won: boolean;
  draw?: boolean;
  myIgn: string;
  oppIgn: string;
  payout: number;
  onClose: () => void;
  closeLabel?: string;
}

export function VictoryScreen({ won, draw, myIgn, oppIgn, payout, onClose, closeLabel = "🔙 Zurück zur Lobby" }: Props) {
  const [confetti] = useState(() =>
    Array.from({ length: won ? 80 : 0 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      duration: 2 + Math.random() * 2,
      hue: Math.floor(Math.random() * 360),
      size: 6 + Math.random() * 8,
    })),
  );

  useEffect(() => {
    playSound(won ? "open" : "click");
    // German TTS announcement (best-effort, not all browsers support de-DE)
    try {
      if ("speechSynthesis" in window && !draw) {
        const utter = new SpeechSynthesisUtterance(won ? "Du hast gewonnen!" : "Du hast verloren!");
        utter.lang = "de-DE";
        utter.rate = 1.05;
        utter.volume = 0.7;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
      }
    } catch { /* ignore TTS errors */ }
    return () => { try { window.speechSynthesis?.cancel(); } catch {} };
  }, [won, draw]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(20px)" }}>
      {confetti.map((c) => (
        <span key={c.id} aria-hidden
          style={{
            position: "absolute", top: -20, left: `${c.left}%`,
            width: c.size, height: c.size,
            background: `hsl(${c.hue} 90% 60%)`, borderRadius: 2,
            animation: `confettiFall ${c.duration}s ${c.delay}s linear forwards`,
          }} />
      ))}

      <div className="glass-strong rounded-3xl p-10 max-w-md w-full text-center animate-fade-up border-2 relative"
        style={{
          borderColor: draw ? "hsl(var(--game-gold))" : won ? "hsl(var(--game-green))" : "hsl(var(--game-red))",
          boxShadow: `0 0 60px ${draw ? "hsl(var(--game-gold) / 0.6)" : won ? "hsl(var(--game-green) / 0.6)" : "hsl(var(--game-red) / 0.5)"}`,
        }}>
        <div className="flex justify-center mb-5">
          <img
            src={`https://mc-heads.net/avatar/${encodeURIComponent(won ? myIgn : oppIgn)}/${won ? 128 : 64}`}
            alt=""
            className={`rounded-xl ${won ? "h-32 w-32" : "h-16 w-16"}`}
            style={{
              imageRendering: "pixelated",
              boxShadow: won ? "0 0 40px hsl(var(--game-gold))" : "0 0 20px rgba(255,255,255,0.2)",
              filter: won ? "none" : "grayscale(0.7)",
            }}
          />
        </div>

        <h2 className="font-pixel text-2xl mb-2 text-glow-sm"
          style={{ color: draw ? "hsl(var(--game-gold))" : won ? "hsl(var(--game-green))" : "hsl(var(--game-red))" }}>
          {draw ? "🤝 UNENTSCHIEDEN" : won ? "🏆 GEWONNEN!" : "💀 VERLOREN"}
        </h2>

        {!draw && payout > 0 && (
          <p className="font-pixel text-3xl mb-4"
            style={{
              color: won ? "hsl(var(--game-green))" : "hsl(var(--game-red))",
              textShadow: `0 0 16px currentColor`,
            }}>
            {won ? "+" : "-"}{formatCoins(payout)}
          </p>
        )}

        <p className="text-white/60 text-sm mb-6">
          {draw ? "Eure Einsätze wurden zurückerstattet."
            : won ? "Coins wurden deinem Konto gutgeschrieben."
            : `Coins gingen an ${oppIgn}.`}
        </p>

        <button onClick={onClose}
          className="font-pixel text-[11px] px-6 py-4 rounded-xl bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.4)]">
          {closeLabel}
        </button>
      </div>

      <style>{`@keyframes confettiFall {
        0% { transform: translateY(0) rotate(0deg); opacity: 1; }
        100% { transform: translateY(120vh) rotate(720deg); opacity: 0; }
      }`}</style>
    </div>
  );
}
