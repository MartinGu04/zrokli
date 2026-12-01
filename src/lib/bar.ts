import { TIER_LIMITS, type Tier } from "./scoring";

/** Log10 bounds of each tier, symmetric around the answer (0). */
export const BAR_L = {
  bul: Math.log10(TIER_LIMITS.bul),
  direct: Math.log10(TIER_LIMITS.direct),
  close: Math.log10(TIER_LIMITS.close),
  alive: Math.log10(TIER_LIMITS.alive),
};

/** Visible half-range (decades) before expansion: just past ÷10…×10. */
export const BAR_R0 = 1.25;

export interface Zone {
  from: number;
  to: number;
  tier: Tier;
}

/** The bar's threshold structure for a visible half-range R. */
export function barZones(R: number): Zone[] {
  const L = BAR_L;
  return [
    { from: -R, to: -L.alive, tier: "out" },
    { from: -L.alive, to: -L.close, tier: "alive" },
    { from: -L.close, to: -L.direct, tier: "close" },
    { from: -L.direct, to: -L.bul, tier: "direct" },
    { from: -L.bul, to: L.bul, tier: "bul" },
    { from: L.bul, to: L.direct, tier: "direct" },
    { from: L.direct, to: L.close, tier: "close" },
    { from: L.close, to: L.alive, tier: "alive" },
    { from: L.alive, to: R, tier: "out" },
  ];
}

/** Visible half-range for the current (animated) marker positions: expands to keep every marker on screen. */
export function barRange(positions: number[]): number {
  return Math.max(BAR_R0, Math.max(0, ...positions.map(Math.abs)) + 0.3);
}

export interface FillSpan {
  tier: Tier;
  from: number;
  to: number;
}

/**
 * Coloured spans between the answer (0) and a marker at `end` (log10 ratio).
 * Only the stretch between them is coloured; the opposite side and everything beyond the
 * marker stay neutral. Exact guesses (≤ ×1.02) get no fill at all.
 */
export function fillSpans(end: number, zones: Zone[], exact = false): FillSpan[] {
  if (exact || end === 0) return [];
  const lo = Math.min(0, end);
  const hi = Math.max(0, end);
  return zones
    .map((z) => ({ tier: z.tier, from: Math.max(lo, z.from), to: Math.min(hi, z.to) }))
    .filter((s) => s.to - s.from > 1e-12);
}

/** Thresholds crossed (in order) by a marker flying out to |end|: ×1.1, ×2, ×10, ×100, ×1000… */
export function crossedThresholds(end: number): number[] {
  const t = Math.abs(end);
  const marks = [BAR_L.direct, BAR_L.close, BAR_L.alive];
  for (let n = 2; n <= Math.floor(t); n++) marks.push(n);
  return marks.filter((m) => m < t);
}
