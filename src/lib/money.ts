// Money formatting helper. Amounts are coin amounts — ALWAYS integer (no
// decimal places anywhere on the site). HugoSMP /pay sends "$6,700" which
// means 6700 coins — see parseCoinAmount() below for parsing.
//
// formatCoins → "6.700 Coins" (German locale, integer, with " Coins" suffix)
// formatUsd / formatUsdCompact are aliases kept for backwards compatibility
// with existing call sites — they all render the same integer-only output.
export const formatCoins = (n: number | string | null | undefined): string => {
  const cleaned = typeof n === "string" ? n.replace(/[^\d-]/g, "") : String(n ?? 0);
  const v = Math.floor(Number(cleaned));
  if (!Number.isFinite(v)) return "0 Coins";
  return v.toLocaleString("de-DE") + " Coins";
};

export const formatUsd = formatCoins;
export const formatUsdCompact = formatCoins;

/**
 * Parse a coin amount that may include currency symbols and thousand separators.
 *   "$6,700"    -> 6700
 *   "6,700"     -> 6700
 *   "6700"      -> 6700
 *   "$6,700.00" -> 6700  (decimals dropped — coins are always integers)
 */
export const parseCoinAmount = (raw: string | number | null | undefined): number => {
  if (raw == null) return 0;
  if (typeof raw === "number") return Math.floor(raw);
  const cleaned = String(raw).replace(/[$\s,]/g, "");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.floor(n) : 0;
};

export const PLATFORM_FEE_PCT = 5;
