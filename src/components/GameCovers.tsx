import { useEffect, useState } from "react";
import { MC, MItem } from "@/lib/mcAssets";

export { MC, MItem };

const cellBase =
  "aspect-square rounded-[4px] border border-white/15 flex items-center justify-center transition-all duration-200";

/* ------------------------------------------------------------------ */
/* TicTacToe — Schwert (X) gewinnt diagonal gegen Apfel (O)           */
/* ------------------------------------------------------------------ */
export const TicTacToeCover = () => {
  // X wins via diagonal 0,4,8. Five clean moves, then highlight, then clear.
  // Order: X(0), O(1), X(4), O(2), X(8) → X wins.
  const moves: Array<{ idx: number; player: "X" | "O" }> = [
    { idx: 0, player: "X" },
    { idx: 1, player: "O" },
    { idx: 4, player: "X" },
    { idx: 2, player: "O" },
    { idx: 8, player: "X" },
  ];
  const HIGHLIGHT_FRAMES = 4;
  const CLEAR_FRAMES = 1;
  const TOTAL = moves.length + HIGHLIGHT_FRAMES + CLEAR_FRAMES;

  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => (p + 1) % TOTAL), 600);
    return () => clearInterval(id);
  }, [TOTAL]);

  const placedCount = Math.min(phase + 1, moves.length);
  const board: Array<"X" | "O" | null> = Array(9).fill(null);
  for (let i = 0; i < placedCount; i++) board[moves[i].idx] = moves[i].player;

  const inHighlight = phase >= moves.length && phase < moves.length + HIGHLIGHT_FRAMES;
  const winning = inHighlight ? [0, 4, 8] : [];
  const clearing = phase === TOTAL - 1;

  return (
    <div className="grid grid-cols-3 gap-1.5 w-[150px] h-[150px]">
      {board.map((mark, i) => {
        const win = winning.includes(i);
        const showItem = mark !== null && !clearing;
        return (
          <div
            key={i}
            className={cellBase}
            style={{
              background: win
                ? "hsl(var(--game-cyan) / 0.22)"
                : "rgba(255,255,255,0.04)",
              boxShadow: win ? "0 0 18px hsl(var(--game-cyan) / 0.7)" : undefined,
              borderColor: win ? "hsl(var(--game-cyan) / 0.6)" : undefined,
            }}
          >
            {showItem && (
              <MItem
                src={mark === "X" ? MC.netheriteSword : MC.apple}
                size={30}
                glow={mark === "X" ? "hsl(var(--game-cyan))" : "hsl(var(--game-gold))"}
                style={{ animation: "modalIn 200ms ease-out" }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Pixel — verschiedene MC-Items kommen scharf rein                   */
/* ------------------------------------------------------------------ */
const PIXEL_ITEMS = [MC.netheriteSword, MC.diamondBlock, MC.totem, MC.beacon, MC.apple];
export const PixelCover = () => {
  const [b, setB] = useState(20);
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    let dir = -1;
    const id = setInterval(() => {
      setB((v) => {
        let nv = v + dir * 2;
        if (nv <= 0) {
          nv = 0;
          dir = 1;
        } else if (nv >= 20) {
          nv = 20;
          dir = -1;
          setIdx((i) => (i + 1) % PIXEL_ITEMS.length);
        }
        return nv;
      });
    }, 200);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="relative h-[150px] w-[150px] flex items-center justify-center">
      <div
        className="absolute inset-0 rounded-xl"
        style={{ background: "radial-gradient(ellipse at center, hsl(var(--game-purple) / 0.25), transparent 70%)" }}
      />
      <MItem
        src={PIXEL_ITEMS[idx]}
        size={96}
        style={{ filter: `blur(${b}px)`, transition: "filter 180ms" }}
      />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Vier Gewinnt — echtes 7×6 Brett, Chips fallen, 4 in einer Reihe   */
/* ------------------------------------------------------------------ */
const COLS = 7;
const ROWS = 6;
// Skripted demo: einige Chips abwechselnd Gold/Smaragd, am Ende 4 Smaragde diagonal als Win
// Format: [col, player] (Spalten 0-6, Spieler 'G' = gold, 'E' = emerald)
const C4_MOVES: Array<[number, "G" | "E"]> = [
  [3, "G"], [3, "E"],
  [2, "G"], [4, "E"],
  [4, "G"], [2, "E"],
  [5, "G"], [1, "E"],
  // Setze E so, dass am Ende E eine 4-er Diagonale (Spalten 1-4, ansteigend) gewinnt
  [1, "G"], [1, "G"], // Auffüllen Spalte 1 unten
  [2, "G"],           // Auffüllen Spalte 2
  [3, "G"], [4, "G"], // Auffüllen
  [4, "E"],           // E auf Spalte 4 oben → Diagonal-Win später bauen wir manuell
];

function buildBoard(stepCount: number): {
  cells: Array<"G" | "E" | null>;
  winLine: number[];
  finished: boolean;
} {
  // Vorgefertigtes Board mit klar erkennbarer Diagonale (E-Win)
  const cells: Array<"G" | "E" | null> = Array(COLS * ROWS).fill(null);
  // Helper to set: row 0 = top, row 5 = bottom
  const set = (r: number, c: number, v: "G" | "E") => {
    cells[r * COLS + c] = v;
  };
  // Static end-state
  // Diagonal-Win für E: (5,1), (4,2), (3,3), (2,4)
  const finalLayout: Array<{ r: number; c: number; v: "G" | "E" }> = [
    // Bottom row (mostly Gold)
    { r: 5, c: 0, v: "G" }, { r: 5, c: 1, v: "E" }, { r: 5, c: 2, v: "G" },
    { r: 5, c: 3, v: "E" }, { r: 5, c: 4, v: "G" }, { r: 5, c: 5, v: "G" },
    // Row 4
    { r: 4, c: 1, v: "G" }, { r: 4, c: 2, v: "E" }, { r: 4, c: 3, v: "G" },
    { r: 4, c: 4, v: "G" },
    // Row 3
    { r: 3, c: 2, v: "G" }, { r: 3, c: 3, v: "E" }, { r: 3, c: 4, v: "E" },
    // Row 2
    { r: 2, c: 4, v: "E" },
  ];
  // Reveal moves up to stepCount
  for (let i = 0; i < Math.min(stepCount, finalLayout.length); i++) {
    const m = finalLayout[i];
    set(m.r, m.c, m.v);
  }
  const finished = stepCount >= finalLayout.length;
  const winLine = finished
    ? [5 * COLS + 1, 4 * COLS + 2, 3 * COLS + 3, 2 * COLS + 4]
    : [];
  return { cells, winLine, finished };
}

export const Connect4Cover = () => {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t + 1) % 22), 380);
    return () => clearInterval(id);
  }, []);
  const { cells, winLine } = buildBoard(tick);

  return (
    <div
      className="grid grid-cols-7 gap-[3px] p-2 rounded-md"
      style={{
        background: "hsl(var(--game-gold) / 0.18)",
        width: 168,
      }}
    >
      {cells.map((v, i) => {
        const win = winLine.includes(i);
        return (
          <div
            key={i}
            className="aspect-square rounded-full flex items-center justify-center"
            style={{
              background: "rgba(0,0,0,0.45)",
              boxShadow: win
                ? "0 0 14px hsl(var(--game-gold)), inset 0 0 6px hsl(var(--game-gold) / 0.5)"
                : "inset 0 0 4px rgba(0,0,0,0.6)",
              transition: "all 200ms",
            }}
          >
            {v && (
              <div
                className="rounded-full"
                style={{
                  width: "78%",
                  height: "78%",
                  background:
                    v === "G"
                      ? "radial-gradient(circle at 30% 30%, #ffe27a, #d4a017)"
                      : "radial-gradient(circle at 30% 30%, #69ffae, #1a8f4c)",
                  boxShadow: win
                    ? "0 0 10px hsl(var(--game-gold))"
                    : "inset 0 -2px 3px rgba(0,0,0,0.4)",
                  animation: "modalIn 220ms ease-out",
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Build-Game — KORREKTE Minecraft Crafting Recipes                   */
/* ------------------------------------------------------------------ */
// Stick: zwei Holzbretter senkrecht. Wir verwenden hier MC.ironIngot als Stick-Ersatz nicht — wir nehmen ein eigenes Asset:
const STICK = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.20.4/assets/minecraft/textures/item/stick.png";
const PLANK = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.20.4/assets/minecraft/textures/block/oak_planks.png";

// 3x3 grid indices:  0 1 2
//                    3 4 5
//                    6 7 8
const RECIPES: Array<{ ingredients: Record<number, string>; result: string }> = [
  // Diamond Block: 9 Diamanten füllen das ganze Grid
  {
    ingredients: {
      0: MC.diamond, 1: MC.diamond, 2: MC.diamond,
      3: MC.diamond, 4: MC.diamond, 5: MC.diamond,
      6: MC.diamond, 7: MC.diamond, 8: MC.diamond,
    },
    result: MC.diamondBlock,
  },
  // Diamond Sword: 2 Diamanten oben mittig + 1 Stick darunter
  {
    ingredients: { 1: MC.diamond, 4: MC.diamond, 7: STICK },
    result: MC.sword,
  },
  // Diamond Pickaxe: 3 Diamanten oben + 2 Sticks mittig
  {
    ingredients: {
      0: MC.diamond, 1: MC.diamond, 2: MC.diamond,
      4: STICK,
      7: STICK,
    },
    result: MC.pick,
  },
  // Shield: Holzbretter ringförmig + 1 Iron in der Mitte oben
  // Original: H I H / H H H /  H  /
  // Vereinfacht: planks 0,2,3,4,5,7 + iron 1
  {
    ingredients: {
      0: PLANK, 1: MC.ironIngot, 2: PLANK,
      3: PLANK, 4: PLANK, 5: PLANK,
      7: PLANK,
    },
    result: MC.shield,
  },
];

export const BuildCover = () => {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 700);
    return () => clearInterval(id);
  }, []);
  const FRAMES_PER_RECIPE = 6;
  const rIdx = Math.floor(tick / FRAMES_PER_RECIPE) % RECIPES.length;
  const stage = tick % FRAMES_PER_RECIPE; // 0-1 fill, 2-4 show result, 5 fade
  const recipe = RECIPES[rIdx];
  return (
    <div className="flex items-center gap-3">
      <div className="grid grid-cols-3 gap-1 w-[96px]">
        {Array.from({ length: 9 }).map((_, i) => {
          const item = recipe.ingredients[i];
          const show = !!item && stage >= 1 && stage <= 4;
          return (
            <div
              key={i}
              className="aspect-square rounded-sm border border-white/15 flex items-center justify-center"
              style={{ background: "rgba(255,255,255,0.04)" }}
            >
              {show && <MItem src={item} size={16} glow="hsl(var(--game-green))" />}
            </div>
          );
        })}
      </div>
      <span
        style={{
          color: "hsl(var(--game-green))",
          fontSize: 22,
          opacity: stage >= 2 ? 1 : 0.2,
          transition: "opacity 250ms",
          textShadow: "0 0 10px hsl(var(--game-green))",
        }}
      >
        →
      </span>
      <div
        className="h-12 w-12 rounded-md flex items-center justify-center"
        style={{
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.12)",
          boxShadow: stage >= 3 ? "0 0 16px hsl(var(--game-green) / 0.7)" : "none",
          transition: "box-shadow 250ms",
        }}
      >
        {stage >= 3 && <MItem src={recipe.result} size={32} glow="hsl(var(--game-green))" />}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Memory — Flip + Match                                              */
/* ------------------------------------------------------------------ */
const MEM_ITEMS = [MC.diamond, MC.emerald, MC.apple, MC.netherStar];
const MEM_BOARD = (() => {
  const items = [...MEM_ITEMS, MC.redstone, MC.goldIngot, MC.ironIngot, MC.enchantedBook];
  const arr = [...items, ...items];
  const seed = [3, 11, 1, 7, 14, 0, 9, 4, 12, 2, 6, 13, 5, 15, 8, 10];
  return seed.map((i) => arr[i]);
})();

export const MemoryCover = () => {
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < MEM_BOARD.length; i++) {
    for (let j = i + 1; j < MEM_BOARD.length; j++) {
      if (MEM_BOARD[i] === MEM_BOARD[j]) {
        pairs.push([i, j]);
        break;
      }
    }
  }

  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => s + 1), 900);
    return () => clearInterval(id);
  }, []);

  const phasesPerPair = 3;
  const totalPhases = pairs.length * phasesPerPair + 2;
  const cycle = step % totalPhases;
  const matchedSoFar = new Set<number>();
  let currentPair: [number, number] | null = null;
  let currentPhase: 0 | 1 | 2 = 0;

  for (let p = 0; p < pairs.length; p++) {
    const start = p * phasesPerPair;
    if (cycle >= start && cycle < start + phasesPerPair) {
      currentPair = pairs[p];
      currentPhase = (cycle - start) as 0 | 1 | 2;
    }
    if (cycle >= start + phasesPerPair) {
      pairs[p].forEach((idx) => matchedSoFar.add(idx));
    }
  }

  return (
    <div className="grid grid-cols-4 gap-1.5 w-[150px]" style={{ perspective: 600 }}>
      {MEM_BOARD.map((src, i) => {
        const isMatched = matchedSoFar.has(i);
        const isCurrent = currentPair?.includes(i) ?? false;
        const flipped = isCurrent && currentPhase >= 0;
        const glow = isCurrent && currentPhase === 1;
        const removed = isMatched || (isCurrent && currentPhase === 2);

        return (
          <div
            key={i}
            className="aspect-square rounded-sm relative"
            style={{
              transformStyle: "preserve-3d",
              transition: "transform 350ms, opacity 250ms",
              transform: flipped && !removed ? "rotateY(180deg)" : "rotateY(0deg)",
              opacity: removed ? 0.15 : 1,
            }}
          >
            <div
              className="absolute inset-0 rounded-sm border flex items-center justify-center"
              style={{
                background: "rgba(255,255,255,0.06)",
                borderColor: "rgba(255,255,255,0.18)",
                backfaceVisibility: "hidden",
              }}
            >
              <span className="font-pixel text-[10px] text-white/40">?</span>
            </div>
            <div
              className="absolute inset-0 rounded-sm border flex items-center justify-center"
              style={{
                background: glow ? "hsl(var(--game-blue) / 0.35)" : "rgba(255,255,255,0.08)",
                borderColor: glow ? "hsl(var(--game-blue))" : "rgba(255,255,255,0.25)",
                boxShadow: glow ? "0 0 14px hsl(var(--game-blue))" : undefined,
                transform: "rotateY(180deg)",
                backfaceVisibility: "hidden",
              }}
            >
              <MItem src={src} size={18} glow={glow ? "hsl(var(--game-blue))" : undefined} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Replika — pattern shows then user rebuilds                         */
/* ------------------------------------------------------------------ */
export const ReplikaCover = () => {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 600);
    return () => clearInterval(id);
  }, []);
  const pattern = [0, 2, 4, 6, 8];
  const phase = tick % 8;
  let visibleCells: number[] = [];
  if (phase === 0 || phase === 1) visibleCells = pattern;
  else if (phase === 2) visibleCells = [];
  else if (phase >= 3 && phase <= 6) visibleCells = pattern.slice(0, phase - 2);
  else visibleCells = pattern;

  return (
    <div className="grid grid-cols-3 gap-1.5 w-[140px]">
      {Array.from({ length: 9 }).map((_, i) => {
        const on = visibleCells.includes(i);
        return (
          <div
            key={i}
            className="aspect-square rounded-sm border border-white/15 flex items-center justify-center"
            style={{
              background: on ? "hsl(var(--game-pink) / 0.18)" : "rgba(255,255,255,0.04)",
              boxShadow: on ? "0 0 12px hsl(var(--game-pink) / 0.7)" : undefined,
              transition: "all 250ms",
            }}
          >
            {on && <MItem src={MC.redstone} size={18} glow="hsl(var(--game-pink))" />}
          </div>
        );
      })}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Bomb — TNT countdown + Minecraft-Explosion am Ende                 */
/* ------------------------------------------------------------------ */
export const BombCover = () => {
  // Cycle: 15 → 0, dann ~700ms Explosion, dann reset
  const [t, setT] = useState(15);
  const [exploding, setExploding] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setT((v) => {
        if (v <= 0) {
          setExploding(true);
          window.setTimeout(() => {
            setExploding(false);
            setT(15);
          }, 700);
          return 0;
        }
        return v - 1;
      });
    }, 350);
    return () => clearInterval(id);
  }, []);

  const danger = t <= 4 && !exploding;

  return (
    <div className={`relative flex flex-col items-center gap-3 ${danger ? "animate-bomb-shake" : ""}`}
         style={{ width: 150, height: 150, justifyContent: "center" }}>
      {!exploding ? (
        <>
          <MItem
            src={MC.tnt}
            size={64}
            style={{
              filter: `drop-shadow(0 0 ${danger ? 22 : 12}px hsl(var(--game-red) / ${danger ? 0.95 : 0.6}))`,
              transition: "filter 200ms",
            }}
          />
          <div
            className="font-pixel text-[14px] tracking-widest"
            style={{
              color: danger ? "hsl(var(--game-red))" : "white",
              textShadow: danger ? "0 0 14px hsl(var(--game-red))" : "0 0 8px rgba(255,255,255,0.4)",
            }}
          >
            00:{t.toString().padStart(2, "0")}
          </div>
        </>
      ) : (
        // Minecraft-Style Pixel-Explosion: konzentrische Rings + Particle-Pixel
        <div className="relative w-full h-full flex items-center justify-center">
          {/* Outer flash */}
          <div
            className="absolute rounded-full"
            style={{
              width: 130,
              height: 130,
              background:
                "radial-gradient(circle, #fff 0%, #ffe27a 25%, hsl(var(--game-red)) 55%, transparent 80%)",
              animation: "explosion-pulse 700ms ease-out forwards",
              opacity: 0.95,
            }}
          />
          {/* Pixel particles */}
          {Array.from({ length: 14 }).map((_, i) => {
            const angle = (i / 14) * Math.PI * 2;
            const dist = 55 + (i % 3) * 8;
            const x = Math.cos(angle) * dist;
            const y = Math.sin(angle) * dist;
            const colors = ["#ffe27a", "#ff7043", "#fff", "#aa3a1f"];
            return (
              <div
                key={i}
                className="absolute"
                style={{
                  width: 8,
                  height: 8,
                  background: colors[i % colors.length],
                  left: "50%",
                  top: "50%",
                  imageRendering: "pixelated",
                  transform: `translate(-50%, -50%)`,
                  animation: `particle-fly 700ms ease-out forwards`,
                  ["--tx" as string]: `${x}px`,
                  ["--ty" as string]: `${y}px`,
                } as React.CSSProperties}
              />
            );
          })}
          {/* "BOOM" text */}
          <div
            className="font-pixel relative"
            style={{
              color: "#fff",
              fontSize: 18,
              textShadow: "0 0 14px #ff5722, 0 0 4px #fff",
              animation: "modalIn 200ms ease-out",
            }}
          >
            BOOM!
          </div>
        </div>
      )}
    </div>
  );
};
