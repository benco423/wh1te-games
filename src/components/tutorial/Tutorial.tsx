import { useEffect, useRef, useState } from "react";
import { ChevronRight, X, Volume2, VolumeX, Mic } from "lucide-react";
import type { Profile } from "@/hooks/useAuth";
import { speak, cancelSpeech } from "@/lib/tts";
import { useTutorial } from "./TutorialContext";
import { TUTORIAL_STEPS } from "./tutorialData";
import { DepositDemo } from "./DepositDemo";
import { WithdrawDemo } from "./WithdrawDemo";
import { GameplayDemo } from "./GameplayDemo";

interface Props {
  profile: Profile;
  onClose: () => void;
}

export const Tutorial = ({ profile, onClose }: Props) => {
  const { step, setStep, clickedGames } = useTutorial();
  const [muted, setMuted] = useState(false);
  const spokenStep = useRef(-1);
  const idleTimer = useRef<number | null>(null);

  // Speak step intro once per step
  useEffect(() => {
    if (muted) {
      cancelSpeech();
      return;
    }
    if (spokenStep.current === step) return;
    spokenStep.current = step;
    const lines: Record<number, string> = {
      1: `Willkommen bei WH1TE GAMES, ${profile.minecraft_ign}! Ich bin dein persönlicher Guide. Ich zeige dir alles was du wissen musst — die Spiele, das Einzahlen, und wie du anfängst zu spielen. Lass uns loslegen.`,
      2: "Du siehst jetzt alle unsere Spiele. Klick einfach auf ein Spiel das dich interessiert und ich erkläre es dir sofort.",
      3: "Jetzt erkläre ich dir wie das Einzahlen funktioniert. Klick in deinem Profil auf Einzahlen. Dann gibst du den Betrag ein — mindestens tausend Coins. Du bekommst einen Command, den du auf hugosmp.net im Minecraft-Chat eingibst. Wichtig: Du hast nur fünfzehn Minuten Zeit. Sobald der Bot deine Zahlung erkannt hat, wird dein Kontostand sofort aktualisiert.",
      4: "Das Auszahlen funktioniert genauso einfach. Geh in dein Profil, klick auf Auszahlen und gib den Betrag ein. Der Bot überweist dir das Geld innerhalb von dreißig Sekunden direkt in Minecraft.",
      5: "So läuft ein Spiel ab. Du erstellst eine Lobby, wählst deinen Einsatz, ein Gegner tritt bei, und sobald beide bereit sind startet das Spiel. Wer gewinnt, bekommt den Einsatz des Gegners — minus fünf Prozent Plattformgebühr. Viel Erfolg beim Spielen!",
    };
    const t = window.setTimeout(() => {
      speak(lines[step], { lang: "de-DE", rate: 0.96, pitch: 1.0 });
    }, 250);
    return () => window.clearTimeout(t);
  }, [step, muted, profile.minecraft_ign]);

  // 45s inactivity hint on step 2
  useEffect(() => {
    if (step !== 2 || muted) return;
    if (idleTimer.current) window.clearTimeout(idleTimer.current);
    if (clickedGames.length === 0) {
      idleTimer.current = window.setTimeout(() => {
        speak(
          "Klick einfach auf ein Spiel um mehr darüber zu erfahren. Ich warte auf dich.",
          { lang: "de-DE", rate: 0.96 },
        );
      }, 45000);
    }
    return () => {
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
    };
  }, [step, clickedGames.length, muted]);

  // Step 2 side-effects: scroll to games + dim everything except the games grid.
  useEffect(() => {
    if (step !== 2) {
      document.body.classList.remove("tutorial-dim-all");
      return;
    }
    const el = document.getElementById("games");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    document.body.classList.add("tutorial-dim-all");
    return () => document.body.classList.remove("tutorial-dim-all");
  }, [step]);

  useEffect(
    () => () => {
      cancelSpeech();
      document.body.classList.remove("tutorial-dim-all");
    },
    [],
  );

  const next = () => {
    if (step < TUTORIAL_STEPS.length) setStep(step + 1);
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
  const isTopPanel = step === 2;
  const canAdvanceStep2 = clickedGames.length >= 1;

  // ─────────────────── Top Panel (Step 2) ───────────────────
  if (isTopPanel) {
    return (
      <>
        {/* Light dim of page so games are visible */}
        <div
          className="fixed inset-0 z-[55] pointer-events-none animate-modal-in"
          style={{ background: "rgba(0,0,0,0.5)" }}
        />
        <div className="fixed top-0 left-0 right-0 z-[60] p-4 animate-fade-in">
          <div
            className="glass-strong rounded-2xl px-5 py-4 max-w-3xl mx-auto flex items-center gap-4"
            style={{ boxShadow: "0 0 40px rgba(255,255,255,0.18)" }}
          >
            <div className="relative h-12 w-12 shrink-0">
              <Mic className="h-12 w-12 text-white p-2 rounded-full bg-white/10 animate-pulse" />
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  boxShadow: "0 0 24px hsl(var(--game-cyan) / 0.6)",
                  animation: "pulseGlow 2s ease-in-out infinite",
                }}
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-pixel text-[10px] text-white/55 mb-1">
                SCHRITT 2 / 5 — SPIELE ENTDECKEN
              </p>
              <p className="text-sm text-white/90 leading-snug">
                Klick auf ein Spiel das du erklärt haben möchtest!{" "}
                <span className="text-white/50">
                  ({clickedGames.length}/1 erkundet)
                </span>
              </p>
            </div>
            <button
              onClick={toggleMute}
              aria-label={muted ? "Stimme an" : "Stimme aus"}
              className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition shrink-0"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              onClick={next}
              disabled={!canAdvanceStep2}
              className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-2 shrink-0"
              style={{ boxShadow: "0 0 18px rgba(255,255,255,0.35)" }}
            >
              WEITER <ChevronRight className="h-3 w-3" />
            </button>
            <button
              onClick={skip}
              aria-label="Schließen"
              className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ProgressDots step={step} />
        </div>
      </>
    );
  }

  // ─────────────────── Full Overlay (Steps 1, 3, 4, 5) ───────────────────
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-6 animate-modal-in"
      style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(16px)" }}
    >
      <div
        className="relative glass-strong rounded-2xl p-8 max-w-2xl w-full"
        style={{
          boxShadow: "0 0 60px rgba(255,255,255,0.18), 0 20px 60px rgba(0,0,0,0.6)",
        }}
      >
        {/* Top right controls */}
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
            aria-label="Tutorial überspringen"
            className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step content */}
        <div key={step} className="animate-fade-up">
          {step === 1 && <Step1 headSrc={headSrc} ign={profile.minecraft_ign} />}
          {step === 3 && <Step3 />}
          {step === 4 && <Step4 />}
          {step === 5 && <Step5 />}
        </div>

        <ProgressDots step={step} />

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            onClick={skip}
            className="text-[11px] text-white/45 hover:text-white transition"
          >
            Tutorial überspringen
          </button>
          <button
            onClick={next}
            className="font-pixel text-[10px] px-5 py-3 rounded-lg flex items-center gap-2 transition bg-white text-black hover:bg-white/90"
            style={{ boxShadow: "0 0 22px rgba(255,255,255,0.35)" }}
          >
            {step === TUTORIAL_STEPS.length ? "LOS GEHT'S 🎮" : "WEITER"}
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
};

const ProgressDots = ({ step }: { step: number }) => (
  <div className="mt-5 flex items-center justify-center gap-1.5">
    {TUTORIAL_STEPS.map((s) => (
      <span
        key={s.id}
        className="h-1.5 rounded-full transition-all duration-300"
        style={{
          width: s.id === step ? 24 : 6,
          background:
            s.id <= step ? "hsl(var(--game-cyan))" : "rgba(255,255,255,0.2)",
          boxShadow:
            s.id === step ? "0 0 10px hsl(var(--game-cyan))" : undefined,
        }}
      />
    ))}
  </div>
);

// ─────────────────── Step 1: Welcome ───────────────────
const Step1 = ({ headSrc, ign }: { headSrc: string; ign: string }) => (
  <div className="text-center">
    <div className="relative mx-auto h-32 w-32 mb-6">
      <img
        src={headSrc}
        alt=""
        className="h-32 w-32 rounded-xl"
        style={{
          imageRendering: "pixelated",
          boxShadow: "0 0 60px rgba(255,255,255,0.55)",
          animation: "pulseGlow 2.4s ease-in-out infinite",
        }}
      />
      <span
        className="absolute -inset-2 rounded-2xl pointer-events-none"
        style={{
          border: "2px solid rgba(255,255,255,0.3)",
          animation: "pulseGlow 2.4s ease-in-out infinite",
        }}
      />
    </div>
    <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-3">
      DEIN PERSÖNLICHER GUIDE
    </p>
    <h2 className="font-pixel text-xl md:text-2xl text-white text-glow-sm mb-4">
      WILLKOMMEN BEI WH1TE GAMES, {ign.toUpperCase()}!
    </h2>
    <p className="text-sm text-white/75 leading-relaxed max-w-md mx-auto">
      Ich zeige dir alles was du wissen musst — die Spiele, das Einzahlen, und
      wie du anfängst zu spielen. Lass uns loslegen.
    </p>
  </div>
);

// ─────────────────── Step 3: Deposit ───────────────────
const Step3 = () => (
  <div className="text-center">
    <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-2">
      SCHRITT 3 / 5
    </p>
    <h2 className="font-pixel text-xl text-white text-glow-sm mb-5">
      💵 EINZAHLEN
    </h2>
    <DepositDemo />
    <p className="text-sm text-white/75 leading-relaxed mt-5 max-w-md mx-auto">
      Klick in deinem Profil auf <b>Einzahlen</b>, gib den Betrag ein
      (min. 1.000 Coins), und nutze den Command auf{" "}
      <span className="font-pixel text-[10px] text-game-cyan">hugosmp.net</span>.
      Du hast <b>15 Minuten</b> Zeit — danach verfällt der Auftrag.
    </p>
  </div>
);

// ─────────────────── Step 4: Withdraw ───────────────────
const Step4 = () => (
  <div className="text-center">
    <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-2">
      SCHRITT 4 / 5
    </p>
    <h2 className="font-pixel text-xl text-white text-glow-sm mb-5">
      💰 AUSZAHLEN
    </h2>
    <WithdrawDemo />
    <p className="text-sm text-white/75 leading-relaxed mt-5 max-w-md mx-auto">
      Profil → <b>Auszahlen</b> → Betrag eingeben. Der Bot überweist dir das
      Geld <b>innerhalb von 30 Sekunden</b> direkt in Minecraft.
    </p>
  </div>
);

// ─────────────────── Step 5: Gameplay ───────────────────
const Step5 = () => (
  <div className="text-center">
    <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-2">
      SCHRITT 5 / 5
    </p>
    <h2 className="font-pixel text-xl text-white text-glow-sm mb-5">
      🎮 SO LÄUFT EIN SPIEL AB
    </h2>
    <GameplayDemo />
    <p className="text-sm text-white/75 leading-relaxed mt-5 max-w-md mx-auto">
      Lobby erstellen → Einsatz wählen → Gegner joint → Beide ready → Spiel
      startet. Wer gewinnt, bekommt den Pot minus 5 % Gebühr.
    </p>
  </div>
);
