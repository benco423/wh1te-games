import { useEffect, useRef, useState } from "react";
import type { Profile } from "@/hooks/useAuth";
import { speak, cancelSpeech } from "@/lib/tts";
import { ChevronRight, Volume2, VolumeX, X } from "lucide-react";

interface Props {
  profile: Profile;
  isAdmin: boolean;
  onClose: () => void;
}

interface Step {
  title: string;
  body: string;
  voice: string;
  emoji: string;
}

const userSteps: Step[] = [
  {
    emoji: "👋",
    title: "Willkommen zurück!",
    body: "Schön dass du wieder da bist. Lass mich dir kurz zeigen was du hier alles tun kannst.",
    voice: "Willkommen zurück! Schön dass du wieder da bist. Lass mich dir kurz alles zeigen.",
  },
  {
    emoji: "🎮",
    title: "Spiele entdecken",
    body: "Scrolle zu unseren 7 Spielen — von TicTacToe bis hin zum brandneuen Bomben-Spiel. Klick einfach auf eine Karte um beizutreten.",
    voice: "Scrolle zu unseren sieben Spielen, von Tic Tac Toe bis hin zum brandneuen Bomben Spiel.",
  },
  {
    emoji: "🎁",
    title: "Creator Code",
    body: "Unterstütze deinen Lieblings-Creator! Trage seinen Code ein und er bekommt 0.5% von jedem deiner Game-Wins. Du kannst jede Woche einen neuen Code wählen.",
    voice: "Trage einen Creator Code ein, um deinen Lieblings Creator mit null komma fünf Prozent jedes Gewinns zu unterstützen.",
  },
  {
    emoji: "💰",
    title: "Coins & Leaderboards",
    body: "Gewinne Spiele, sammle Ingame-Coins und steig im wöchentlichen Leaderboard auf. Daily Challenges geben dir extra Boost.",
    voice: "Gewinne Spiele, sammle Coins und steig im Leaderboard auf.",
  },
];

const adminSteps: Step[] = [
  {
    emoji: "👑",
    title: "Admin-Zugang aktiv",
    body: "Du hast Vollzugriff. Ich zeige dir kurz alle Tools im Admin-Panel.",
    voice: "Willkommen im Admin Panel. Du hast volle Kontrolle.",
  },
  {
    emoji: "💸",
    title: "Transaktionen verwalten",
    body: "Prüfe und genehmige Coin-Ein- und Auszahlungen der Spieler.",
    voice: "Hier kannst du Transaktionen prüfen und freigeben.",
  },
  {
    emoji: "🛡️",
    title: "Spieler & Bans",
    body: "Banne Cheater, vergib Mod-Rollen und passe Coin-Stände an.",
    voice: "Verwalte Spieler, banne Cheater und vergib Rollen.",
  },
  {
    emoji: "🎨",
    title: "Creator Codes",
    body: "Lege Codes für Content-Creator wie wh1tegames oder rzxm an. Jeder Code gibt 0.5% jeder Game-Gebühr an den Creator.",
    voice: "Erstelle Creator Codes für deine Content Creator. Jeder Code gibt null komma fünf Prozent der Gebühr.",
  },
  {
    emoji: "📊",
    title: "Live Dashboard",
    body: "Sieh in Echtzeit wie viele Spieler online sind, welche Games laufen und welcher Creator gerade dominiert.",
    voice: "Im Dashboard siehst du in Echtzeit alle Live Statistiken.",
  },
];

export const WelcomeOverlay = ({ profile, isAdmin, onClose }: Props) => {
  const baseSteps = isAdmin ? adminSteps : userSteps;
  // Personalize the very first voice line with the player's name
  const steps = baseSteps.map((s, i) =>
    i === 0
      ? {
          ...s,
          voice: `Hallo ${profile.username}! ${s.voice}`,
        }
      : s,
  );
  const [step, setStep] = useState(0);
  const [muted, setMuted] = useState(false);
  const spokenForStep = useRef<number>(-1);

  // Speak current step's voice line — but only ONCE per step
  useEffect(() => {
    if (muted) {
      cancelSpeech();
      return;
    }
    if (spokenForStep.current === step) return;
    spokenForStep.current = step;
    const t = setTimeout(() => {
      // Use the SAME voice settings as Tutorial.tsx so the welcome line and the
      // rest of the guide sound identical (cleaner / less robotic).
      speak(steps[step].voice, { lang: "de-DE", rate: 0.96, pitch: 1.0 });
    }, 200);
    return () => clearTimeout(t);
  }, [step, muted, steps]);

  // Cleanup on unmount
  useEffect(() => () => cancelSpeech(), []);

  const next = () => {
    if (step < steps.length - 1) setStep(step + 1);
    else onClose();
  };

  const skip = () => {
    cancelSpeech();
    onClose();
  };

  const toggleMute = () => {
    setMuted((m) => {
      if (!m) cancelSpeech();
      return !m;
    });
  };

  const headSrc = `https://mc-heads.net/avatar/${profile.minecraft_ign}/128`;
  const cur = steps[step];
  const progress = ((step + 1) / steps.length) * 100;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-6 animate-modal-in"
      style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(14px)" }}
    >
      <div
        className="relative glass-strong rounded-2xl p-8 max-w-lg w-full text-center"
        style={{
          boxShadow: isAdmin
            ? "0 0 60px hsl(var(--game-gold) / 0.45), 0 20px 60px rgba(0,0,0,0.6)"
            : "0 0 60px rgba(255,255,255,0.18), 0 20px 60px rgba(0,0,0,0.6)",
        }}
      >
        {/* Top controls */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <button
            onClick={toggleMute}
            aria-label={muted ? "Stimme an" : "Stimme aus"}
            className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={skip}
            aria-label="Schließen"
            className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Avatar + greeting */}
        <div className="relative mx-auto h-28 w-28 mb-5">
          <img
            src={headSrc}
            alt=""
            className="h-28 w-28 rounded-xl"
            style={{
              imageRendering: "pixelated",
              boxShadow: isAdmin
                ? "0 0 60px hsl(var(--game-gold) / 0.7)"
                : "0 0 50px rgba(255,255,255,0.5)",
              animation: "pulseGlow 2.4s ease-in-out infinite",
            }}
          />
          {isAdmin && (
            <div
              className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full font-pixel text-[10px]"
              style={{
                background: "hsl(var(--game-gold))",
                color: "#000",
                boxShadow: "0 0 18px hsl(var(--game-gold) / 0.7)",
              }}
            >
              👑 ADMIN
            </div>
          )}
        </div>

        <p className="font-pixel text-[10px] tracking-widest text-white/50 mb-2">
          HALLO {profile.username.toUpperCase()}
        </p>

        {/* Step content */}
        <div key={step} className="animate-fade-up">
          <div className="text-5xl mb-3">{cur.emoji}</div>
          <h2 className="font-pixel text-xl md:text-2xl text-white text-glow-sm mb-3">
            {cur.title}
          </h2>
          <p className="text-sm text-white/75 leading-relaxed min-h-[60px]">{cur.body}</p>
        </div>

        {/* Progress dots */}
        <div className="mt-6 flex items-center justify-center gap-1.5">
          {steps.map((_, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: i === step ? 24 : 6,
                background:
                  i <= step
                    ? isAdmin
                      ? "hsl(var(--game-gold))"
                      : "hsl(var(--game-cyan))"
                    : "rgba(255,255,255,0.2)",
                boxShadow:
                  i === step
                    ? isAdmin
                      ? "0 0 10px hsl(var(--game-gold))"
                      : "0 0 10px hsl(var(--game-cyan))"
                    : undefined,
              }}
            />
          ))}
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full transition-all duration-500"
            style={{
              width: `${progress}%`,
              background: isAdmin
                ? "linear-gradient(90deg, hsl(var(--game-gold)), hsl(var(--game-cyan)))"
                : "linear-gradient(90deg, hsl(var(--game-cyan)), hsl(var(--game-purple)))",
            }}
          />
        </div>

        {/* Actions */}
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            onClick={skip}
            className="text-[11px] text-white/45 hover:text-white transition"
          >
            Tutorial überspringen
          </button>
          <button
            onClick={next}
            className="font-pixel text-[10px] px-5 py-3 rounded-lg flex items-center gap-2 transition"
            style={{
              background: isAdmin ? "hsl(var(--game-gold))" : "white",
              color: "#000",
              boxShadow: isAdmin
                ? "0 0 22px hsl(var(--game-gold) / 0.55)"
                : "0 0 22px rgba(255,255,255,0.35)",
            }}
          >
            {step === steps.length - 1 ? "LOSLEGEN" : "WEITER"}
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
