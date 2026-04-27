// Reliable Minecraft texture URLs via jsDelivr (CORS enabled)
// Source: InventivetalentDev/minecraft-assets @ 1.20.4
const BASE = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.20.4/assets/minecraft/textures";

const item = (name: string) => `${BASE}/item/${name}.png`;
const block = (name: string) => `${BASE}/block/${name}.png`;

export const MC = {
  // Items
  sword: item("diamond_sword"),
  ironSword: item("iron_sword"),
  netheriteSword: item("netherite_sword"),
  pick: item("diamond_pickaxe"),
  apple: item("golden_apple"),
  emerald: item("emerald"),
  diamond: item("diamond"),
  totem: item("totem_of_undying"),
  netherStar: item("nether_star"),
  enchantedBook: item("enchanted_book"),
  shield: item("shield"),
  elytra: item("elytra"),
  trident: item("trident"),
  mace: item("mace"),
  crossbow: item("crossbow"),
  goldIngot: item("gold_ingot"),
  ironIngot: item("iron_ingot"),
  redstone: item("redstone"),
  chestplate: item("netherite_chestplate"),
  ancientDebris: item("ancient_debris"),
  // Blocks
  diamondBlock: block("diamond_block"),
  netheriteBlock: block("netherite_block"),
  craftingTable: block("crafting_table_top"),
  tnt: block("tnt_side"),
  beacon: block("beacon"),
  dragonEgg: block("dragon_egg"),
};

const FALLBACK = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect width='16' height='16' fill='%23222'/><rect x='4' y='4' width='8' height='8' fill='%23888'/></svg>";

// Pixel-perfect minecraft icon with built-in fallback on error
import { forwardRef } from "react";

export const MItem = forwardRef<HTMLImageElement, {
  src: string;
  size?: number;
  glow?: string;
  className?: string;
  style?: React.CSSProperties;
}>(({ src, size = 28, glow, className, style }, ref) => (
  <img
    ref={ref}
    src={src}
    alt=""
    width={size}
    height={size}
    loading="lazy"
    onError={(e) => {
      const t = e.currentTarget;
      if (t.src !== FALLBACK) t.src = FALLBACK;
    }}
    className={className}
    style={{
      width: size,
      height: size,
      imageRendering: "pixelated",
      filter: glow ? `drop-shadow(0 0 6px ${glow}) drop-shadow(0 0 12px ${glow})` : undefined,
      ...style,
    }}
  />
));
MItem.displayName = "MItem";
