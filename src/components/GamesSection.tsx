import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  TicTacToeCover,
  PixelCover,
  Connect4Cover,
  BuildCover,
  MemoryCover,
  ReplikaCover,
  BombCover,
} from "./GameCovers";
import { playSound } from "@/lib/sound";
import { useAuth } from "@/hooks/useAuth";
import { useTutorial } from "./tutorial/TutorialContext";
import { gameExplanations, gameNames } from "./tutorial/tutorialData";
import { speak, cancelSpeech } from "@/lib/tts";
import { formatUsd } from "@/lib/money";

type GameKey =
  | "tictactoe"
  | "pixel"
  | "connect4"
  | "build"
  | "memory"
  | "replika"
  | "bomb";

type Game = {
  key: GameKey;
  name: string;
  short: string;
  description: string;
  duration: string;
  colorVar: string; // css var name fragment
  Cover: React.FC;
};

const GAMES: Game[] = [
  {
    key: "tictactoe",
    name: "TicTacToe",
    short: "Klassiker. Drei in einer Reihe gewinnt.",
    description:
      "TicTacToe ist ein einfaches Spiel für zwei Spieler auf einem 3×3 Spielfeld. Die Spieler setzen abwechselnd X und O. Wer als erster drei eigene Symbole horizontal, vertikal oder diagonal in einer Reihe hat, gewinnt. Sind alle Felder belegt, endet das Spiel unentschieden.",
    duration: "~2 Min",
    colorVar: "game-cyan",
    Cover: TicTacToeCover,
  },
  {
    key: "pixel",
    name: "Pixel-Game",
    short: "Erkenne das Item, bevor es scharf wird.",
    description:
      "Ein verpixeltes Minecraft-Item wird Stück für Stück schärfer. Wer als erster richtig errät, welches Item es ist, gewinnt die Runde. Schnelle Reaktion bringt Bonus-Coins.",
    duration: "~3 Min",
    colorVar: "game-purple",
    Cover: PixelCover,
  },
  {
    key: "connect4",
    name: "Vier Gewinnt",
    short: "7×6 Grid. Vier Chips in eine Reihe = Sieg.",
    description:
      "Klassisches Vier Gewinnt mit modernem Look. Wirf abwechselnd deine Chips ein und versuche, vier in eine Reihe zu bekommen — horizontal, vertikal oder diagonal.",
    duration: "~4 Min",
    colorVar: "game-gold",
    Cover: Connect4Cover,
  },
  {
    key: "build",
    name: "Build-Game",
    short: "Crafting-Rezepte raten. Wer kennt sich aus?",
    description:
      "Du siehst die Zutaten in einem 3×3 Crafting-Grid. Errate, welches Item gecraftet wird. Original Minecraft Rezepte aus der Wiki — vom Diamantschwert bis zum Beacon.",
    duration: "~4 Min",
    colorVar: "game-green",
    Cover: BuildCover,
  },
  {
    key: "memory",
    name: "Memory",
    short: "Finde alle Paare schneller als dein Gegner.",
    description:
      "Klassisches Memory mit Minecraft-Items. 4×4 Spielfeld, abwechselnd Karten umdrehen. Wer mehr Paare findet, gewinnt.",
    duration: "~5 Min",
    colorVar: "game-blue",
    Cover: MemoryCover,
  },
  {
    key: "replika",
    name: "Replika",
    short: "Merk dir das Muster und baue es nach.",
    description:
      "Ein Block-Muster erscheint kurz und verschwindet wieder. Baue es so schnell wie möglich nach. Mit jeder Runde wird der Timer kürzer und das Muster komplexer.",
    duration: "~5 Min",
    colorVar: "game-pink",
    Cover: ReplikaCover,
  },
  {
    key: "bomb",
    name: "Bomben-Spiel",
    short: "Löse die Aufgabe, bevor die Bombe hochgeht.",
    description:
      "Eine Frage, ein Countdown, eine Bombe. Beantworte deutsche Aufgaben aus dem Pool, bevor der Timer auf 0 fällt — sonst BOOM. Letzter Spieler gewinnt.",
    duration: "~3 Min",
    colorVar: "game-red",
    Cover: BombCover,
  },
];

const colorMap: Record<string, string> = {
  "game-cyan": "hsl(var(--game-cyan))",
  "game-purple": "hsl(var(--game-purple))",
  "game-gold": "hsl(var(--game-gold))",
  "game-green": "hsl(var(--game-green))",
  "game-blue": "hsl(var(--game-blue))",
  "game-pink": "hsl(var(--game-pink))",
  "game-red": "hsl(var(--game-red))",
};

type Tab = "popular" | "all";

export const GamesSection = ({ onLogin }: { onLogin: () => void }) => {
  const [active, setActive] = useState<Game | null>(null);
  // Default to ALL games so users see every game immediately when they
  // scroll to "Spiele entdecken" — no extra click needed.
  const [tab, setTab] = useState<Tab>("all");
  const { active: tutorialActive, step: tutorialStep, trackClick } = useTutorial();
  const inTutorialStep2 = tutorialActive && tutorialStep === 2;

  // Top 4 = TicTacToe, Vier Gewinnt, Memory, Replika
  const popular = [GAMES[0], GAMES[2], GAMES[4], GAMES[5]];

  // During tutorial step 2, force the "all" tab so every glowing tile is visible.
  const effectiveTab: Tab = inTutorialStep2 ? "all" : tab;
  const visibleGames = effectiveTab === "all" ? GAMES : popular;

  return (
    <section id="games" className="relative z-10 py-20">
      <div className="container mx-auto">
        <div className="flex items-end justify-between mb-8 flex-wrap gap-4">
          <div>
            <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-3">
              ENTDECKE
            </p>
            <h2 className="font-pixel text-3xl sm:text-4xl text-glow">
              WH1TE GAMES
            </h2>
            <p className="text-white/65 mt-3 max-w-xl">
              7 echte Multiplayer-Minigames. Klicke auf eine Karte für die Details — und melde dich an, um mitzuspielen.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 font-pixel text-[10px] glass px-3 py-2 rounded-full">
              <span className="h-2 w-2 rounded-full bg-game-cyan animate-live-dot" style={{ boxShadow: "0 0 10px hsl(var(--game-cyan))" }} />
              ALLE LIVE
            </span>
            <Link
              to="/leaderboard"
              onMouseEnter={() => playSound("hover")}
              onClick={() => playSound("click")}
              className="font-pixel text-[10px] px-3 py-2 rounded-full glass hover:bg-white/10 transition text-white"
            >
              🏆 LEADERBOARD
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 mb-6">
          <TabButton
            active={effectiveTab === "popular"}
            onClick={() => { playSound("click"); setTab("popular"); }}
            label="🔥 BELIEBT"
            count={popular.length}
          />
          <TabButton
            active={effectiveTab === "all"}
            onClick={() => { playSound("click"); setTab("all"); }}
            label="🎮 ALLE SPIELE"
            count={GAMES.length}
          />
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {visibleGames.map((g, i) => {
            const color = colorMap[g.colorVar];
            const cardClass = inTutorialStep2
              ? "tutorial-spotlight tutorial-spotlight-card"
              : "";
            return (
              <button
                key={g.key}
                onClick={() => {
                  playSound("open");
                  if (inTutorialStep2) {
                    trackClick(g.key);
                    cancelSpeech();
                    speak(gameExplanations[g.key] ?? `${gameNames[g.key]}.`,
                      { lang: "de-DE", rate: 0.96, pitch: 1.0 });
                  }
                  setActive(g);
                }}
                onMouseEnter={() => playSound("hover")}
                className={`group relative text-left rounded-2xl glass card-hover p-5 overflow-hidden animate-fade-up ${cardClass}`}
                style={{
                  outline: "none",
                  animationDelay: `${i * 70}ms`,
                  border: `1px solid ${color}55`,
                  boxShadow: `0 0 30px ${color}33, inset 0 0 20px ${color}10`,
                }}
              >
                <span
                  className="absolute inset-0 pointer-events-none opacity-70"
                  style={{
                    background: `radial-gradient(ellipse at top, ${color}22, transparent 70%)`,
                  }}
                />
                <span
                  className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                  style={{
                    background: `radial-gradient(ellipse at center, ${color}33, transparent 70%)`,
                  }}
                />
                <div className="relative flex items-center justify-between mb-4">
                  <span
                    className="inline-flex items-center gap-1.5 font-pixel text-[9px] px-2 py-1 rounded-full"
                    style={{ color, background: `${color}1A`, border: `1px solid ${color}55` }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full animate-live-dot"
                      style={{ background: color, boxShadow: `0 0 8px ${color}` }}
                    />
                    LIVE
                  </span>
                  <span className="font-pixel text-[9px] text-white/45">{g.duration}</span>
                </div>

                <div
                  className="relative h-[170px] flex items-center justify-center rounded-xl mb-5"
                  style={{
                    background: `radial-gradient(ellipse at center, ${color}28 0%, transparent 70%)`,
                  }}
                >
                  <g.Cover />
                </div>

                <h3
                  className="relative font-pixel text-base mb-2"
                  style={{ color: "white", textShadow: `0 0 14px ${color}` }}
                >
                  {g.name.toUpperCase()}
                </h3>
                <p className="relative text-sm text-white/65 leading-relaxed">{g.short}</p>
              </button>
            );
          })}
        </div>
      </div>

      {active && <GameModal game={active} color={colorMap[active.colorVar]} onClose={() => { playSound("close"); setActive(null); }} onLogin={onLogin} />}
    </section>
  );
};

const TabButton = ({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) => (
  <button
    onClick={onClick}
    onMouseEnter={() => playSound("hover")}
    className={`font-pixel text-[10px] px-4 py-3 rounded-xl transition-all ${
      active
        ? "bg-white text-black shadow-[0_0_22px_rgba(255,255,255,0.4)]"
        : "glass text-white/70 hover:text-white hover:bg-white/10"
    }`}
  >
    {label} <span className="opacity-60">({count})</span>
  </button>
);

const GameModal = ({
  game,
  color,
  onClose,
  onLogin,
}: {
  game: Game;
  color: string;
  onClose: () => void;
  onLogin: () => void;
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onEsc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onEsc);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  // All games are now playable through the unified lobby flow
  const playable = true;

  const handlePlay = () => {
    playSound("click");
    if (!user) {
      onLogin();
      return;
    }
    if (!playable) return;
    onClose();
    // All games (incl. tictactoe) go through the unified lobby flow
    navigate(`/lobbies/${game.key}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70"
        style={{ backdropFilter: "blur(20px)" }}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal
        className="relative animate-modal-in glass-strong rounded-2xl max-w-2xl w-full p-6 sm:p-8"
        style={{ boxShadow: `0 0 60px ${color}55, 0 20px 60px rgba(0,0,0,0.6)` }}
      >
        <button
          onClick={onClose}
          aria-label="Schließen"
          className="absolute top-4 right-4 h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white text-lg transition"
        >
          ×
        </button>

        <div className="grid sm:grid-cols-[200px_1fr] gap-6 items-start">
          <div
            className="h-[200px] rounded-xl flex items-center justify-center"
            style={{
              background: `radial-gradient(ellipse at center, ${color}26 0%, transparent 70%)`,
              border: `1px solid ${color}33`,
            }}
          >
            <game.Cover />
          </div>

          <div>
            <span
              className="inline-flex items-center gap-1.5 font-pixel text-[9px] px-2 py-1 rounded-full mb-3"
              style={{ color, background: `${color}1A`, border: `1px solid ${color}55` }}
            >
              <span className="h-1.5 w-1.5 rounded-full animate-live-dot" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
              LIVE
            </span>
            <h3
              className="font-pixel text-2xl mb-3"
              style={{ color: "white", textShadow: `0 0 18px ${color}` }}
            >
              {game.name.toUpperCase()}
            </h3>

            <div className="flex flex-wrap gap-2 mb-4 text-[11px] font-pixel">
              <Tag>👥 2 SPIELER</Tag>
              <Tag>⏱ {game.duration}</Tag>
              <Tag>$ Custom Einsatz</Tag>
              {!playable && <Tag>🔜 BALD VERFÜGBAR</Tag>}
            </div>

            <p className="text-white/75 text-sm leading-relaxed">{game.description}</p>

            <div className="mt-6 flex gap-3 flex-wrap">
              <button
                onClick={handlePlay}
                disabled={!playable && !!user}
                onMouseEnter={() => playSound("hover")}
                className="font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.3)] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {!user ? "🔑 ANMELDEN ZUM SPIELEN" : playable ? "🎮 JETZT SPIELEN" : "🔜 BALD"}
              </button>
              <button
                onClick={onClose}
                onMouseEnter={() => playSound("hover")}
                className="font-pixel text-[10px] px-5 py-3 rounded-lg border border-white/20 text-white/80 hover:bg-white/10 transition"
              >
                SCHLIESSEN
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Tag = ({ children }: { children: React.ReactNode }) => (
  <span className="px-2.5 py-1.5 rounded-md bg-white/5 border border-white/10 text-white/80">{children}</span>
);
