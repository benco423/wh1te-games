import bgLogo from "@/assets/wh1te-games-bg.png";
import { useMemo } from "react";
import { MC } from "@/lib/mcAssets";

const ITEMS = [
  { url: MC.mace, size: 52 },
  { url: MC.netheriteSword, size: 44 },
  { url: MC.trident, size: 48 },
  { url: MC.diamondBlock, size: 56 },
  { url: MC.ancientDebris, size: 60 },
  { url: MC.netheriteBlock, size: 40 },
  { url: MC.sword, size: 44 },
  { url: MC.pick, size: 36 },
  { url: MC.apple, size: 32 },
  { url: MC.emerald, size: 48 },
  { url: MC.totem, size: 64 },
  { url: MC.elytra, size: 38 },
  { url: MC.shield, size: 54 },
  { url: MC.diamond, size: 46 },
  { url: MC.beacon, size: 50 },
  { url: MC.chestplate, size: 42 },
  { url: MC.netherStar, size: 50 },
  { url: MC.dragonEgg, size: 58 },
  { url: MC.enchantedBook, size: 50 },
  { url: MC.goldIngot, size: 46 },
];


export const SiteBackground = () => {
  // Stars: deterministic random per mount
  const stars = useMemo(
    () =>
      Array.from({ length: 40 }).map((_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 12,
        duration: 8 + Math.random() * 14,
        size: 8 + Math.random() * 10,
        char: Math.random() > 0.5 ? "+" : "×",
      })),
    []
  );

  const items = useMemo(
    () =>
      ITEMS.map((it, i) => ({
        ...it,
        delay: (i * 1.7) % 18,
        duration: 16 + (i % 7) * 3,
      })),
    []
  );

  return (
    <div aria-hidden className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
      {/* Layer 1: blurred logo */}
      <img
        src={bgLogo}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        style={{
          filter: "blur(14px)",
          transform: "scale(1.1)",
          opacity: 0.35,
          willChange: "transform",
        }}
      />
      {/* Layer 2: vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.92) 100%)",
        }}
      />
      {/* Layer 3a: stars */}
      {stars.map((s, i) => (
        <span
          key={`s-${i}`}
          className="absolute text-white/80 select-none"
          style={{
            left: `${s.left}vw`,
            top: "100vh",
            fontSize: `${s.size}px`,
            animation: `floatStar ${s.duration}s linear ${s.delay}s infinite`,
            willChange: "transform, opacity",
            textShadow: "0 0 10px rgba(255,255,255,0.85)",
          }}
        >
          {s.char}
        </span>
      ))}
      {/* Layer 3b: items */}
      {items.map((it, i) => (
        <img
          key={`it-${i}`}
          src={it.url}
          alt=""
          loading="lazy"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
          className="absolute"
          style={{
            width: it.size,
            height: it.size,
            imageRendering: "pixelated",
            animation: `fly-${i} ${it.duration}s linear ${it.delay}s infinite`,
            filter: "drop-shadow(0 0 6px rgba(255,255,255,0.25))",
            willChange: "transform, opacity, left, top",
          }}
        />
      ))}
    </div>
  );
};
