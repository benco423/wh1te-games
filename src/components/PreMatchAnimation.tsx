import { useEffect, useState } from "react";

/**
 * Full-screen pre-match animation. Triggered when both players are ready.
 * Each game has its own theme. After ~3.5s onDone() fires.
 *
 * Themes:
 *  - tictactoe : grid sweep with X / O symbols filling cells
 *  - pixel     : screen shatters into 1000 pixels and reassembles
 *  - connect4  : chips drop from top into slots
 *  - build     : 3x3 crafting grid items pulse
 *  - memory    : cards flip in sequence
 *  - replika   : random pattern blocks light up
 *  - bomb      : red flash + ticking countdown
 */
export type GameTheme =
  | "tictactoe" | "pixel" | "connect4" | "build" | "memory" | "replika" | "bomb";

const THEME_COLOR: Record<GameTheme, string> = {
  tictactoe: "var(--game-cyan)",
  pixel: "var(--game-purple)",
  connect4: "var(--game-gold)",
  build: "var(--game-green)",
  memory: "var(--game-blue)",
  replika: "var(--game-pink)",
  bomb: "var(--game-red)",
};

export const PreMatchAnimation = ({
  theme,
  onDone,
}: {
  theme: GameTheme;
  onDone: () => void;
}) => {
  const [count, setCount] = useState(3);
  const color = `hsl(${THEME_COLOR[theme]})`;

  useEffect(() => {
    const intro = window.setTimeout(() => setCount(3), 50);
    const t1 = window.setTimeout(() => setCount(2), 1700);
    const t2 = window.setTimeout(() => setCount(1), 2400);
    const t3 = window.setTimeout(() => setCount(0), 3100);
    const done = window.setTimeout(onDone, 3700);
    return () => {
      [intro, t1, t2, t3, done].forEach(window.clearTimeout);
    };
  }, [onDone]);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden"
      style={{ background: "#000" }}
      aria-hidden
    >
      <ThemeLayer theme={theme} color={color} />
      <div
        key={count}
        className="relative font-pixel text-white animate-count-pop"
        style={{
          fontSize: count === 0 ? "5rem" : "8rem",
          textShadow: `0 0 40px ${color}, 0 0 90px ${color}`,
          color: count === 0 ? color : "white",
        }}
      >
        {count === 0 ? "GO!" : count}
      </div>
    </div>
  );
};

const ThemeLayer = ({ theme, color }: { theme: GameTheme; color: string }) => {
  switch (theme) {
    case "pixel":
      return <PixelShatter color={color} />;
    case "tictactoe":
      return <TicTacToeGrid color={color} />;
    case "connect4":
      return <Connect4Drops color={color} />;
    case "build":
      return <BuildGrid color={color} />;
    case "memory":
      return <MemoryFlip color={color} />;
    case "replika":
      return <ReplikaBlocks color={color} />;
    case "bomb":
      return <BombPulse color={color} />;
  }
};

// Pixel game: 32x20 = 640 pixels falling/scattering then reassembling
const PixelShatter = ({ color }: { color: string }) => {
  const cells = Array.from({ length: 640 });
  return (
    <div className="absolute inset-0 grid pointer-events-none" style={{ gridTemplateColumns: "repeat(32, 1fr)" }}>
      {cells.map((_, i) => (
        <span key={i}
          style={{
            background: color,
            opacity: Math.random() * 0.5 + 0.2,
            animation: `pixelShatter 3.5s cubic-bezier(.4,.2,.2,1) ${(Math.random() * 0.6).toFixed(2)}s both`,
          }}
        />
      ))}
    </div>
  );
};

const TicTacToeGrid = ({ color }: { color: string }) => (
  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
    <div className="grid grid-cols-3 gap-3" style={{ width: "min(70vmin, 540px)", height: "min(70vmin, 540px)" }}>
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i}
          className="rounded-lg flex items-center justify-center font-pixel text-5xl"
          style={{
            border: `2px solid ${color}`,
            background: `${color}15`,
            color,
            textShadow: `0 0 22px ${color}`,
            animation: `cellPulse 3.5s ease-out ${(i * 0.1).toFixed(2)}s both`,
          }}
        >
          {i % 2 === 0 ? "X" : "O"}
        </div>
      ))}
    </div>
  </div>
);

const Connect4Drops = ({ color }: { color: string }) => (
  <div className="absolute inset-0 grid grid-cols-7 gap-2 px-10 pointer-events-none">
    {Array.from({ length: 7 }).map((_, col) => (
      <div key={col} className="flex flex-col-reverse items-center gap-2">
        {Array.from({ length: 6 }).map((_, row) => (
          <span key={row}
            className="rounded-full"
            style={{
              width: 56, height: 56,
              background: color,
              boxShadow: `0 0 20px ${color}`,
              animation: `chipDrop 3.5s cubic-bezier(.5,.05,.5,1) ${(col * 0.12 + row * 0.08).toFixed(2)}s both`,
            }}
          />
        ))}
      </div>
    ))}
  </div>
);

const BuildGrid = ({ color }: { color: string }) => (
  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
    <div className="grid grid-cols-3 gap-2" style={{ width: 360, height: 360 }}>
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i}
          className="rounded"
          style={{
            background: color,
            opacity: 0.85,
            animation: `craftPulse 1.2s ease-in-out ${(i * 0.07).toFixed(2)}s infinite`,
            boxShadow: `0 0 18px ${color}`,
          }}
        />
      ))}
    </div>
  </div>
);

const MemoryFlip = ({ color }: { color: string }) => (
  <div className="absolute inset-0 grid grid-cols-4 gap-3 p-16 pointer-events-none">
    {Array.from({ length: 16 }).map((_, i) => (
      <div key={i}
        className="rounded-lg"
        style={{
          background: color,
          animation: `cardFlip 3.5s ease-in-out ${(i * 0.08).toFixed(2)}s both`,
          boxShadow: `0 0 20px ${color}`,
        }}
      />
    ))}
  </div>
);

const ReplikaBlocks = ({ color }: { color: string }) => (
  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
    <div className="grid grid-cols-5 gap-2" style={{ width: 420, height: 420 }}>
      {Array.from({ length: 25 }).map((_, i) => {
        const lit = Math.random() > 0.5;
        return (
          <div key={i}
            className="rounded"
            style={{
              background: lit ? color : `${color}20`,
              animation: `replikaPulse 0.9s ease-in-out ${(i * 0.04).toFixed(2)}s infinite`,
              boxShadow: lit ? `0 0 15px ${color}` : "none",
            }}
          />
        );
      })}
    </div>
  </div>
);

const BombPulse = ({ color }: { color: string }) => (
  <div className="absolute inset-0 pointer-events-none">
    <div className="absolute inset-0" style={{
      background: `radial-gradient(circle at center, ${color}55 0%, transparent 70%)`,
      animation: "bombPulse 0.5s ease-in-out infinite",
    }} />
    <div className="absolute inset-0 flex items-center justify-center text-9xl" style={{ filter: "grayscale(0.2)" }}>
      💣
    </div>
  </div>
);
