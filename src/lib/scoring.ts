/**
 * Accuracy math. Everything is multiplicative:
 *   ratio  = guess / answer
 *   factor = max(ratio, 1/ratio)   (always ≥ 1)
 *   marker position = log10(ratio) (negative = too low = left)
 */

export type Tier = "bul" | "direct" | "close" | "alive" | "out";
export type Direction = "exact" | "high" | "low";

/** Inclusive upper bounds of each tier's factor. */
export const TIER_LIMITS = {
  bul: 1.02,
  direct: 1.1,
  close: 2,
  alive: 10,
} as const;

/** Relative tolerance so 20/10 is exactly ×2 despite floating point noise. */
const EPS = 1e-9;

export function within(factor: number, limit: number): boolean {
  return factor <= limit * (1 + EPS);
}

export function ratioOf(guess: number, answer: number): number {
  if (!(guess > 0) || !(answer > 0)) throw new RangeError("guess and answer must be positive");
  return guess / answer;
}

export function factorOf(guess: number, answer: number): number {
  const r = ratioOf(guess, answer);
  return r >= 1 ? r : 1 / r;
}

export function tierOf(factor: number): Tier {
  if (within(factor, TIER_LIMITS.bul)) return "bul";
  if (within(factor, TIER_LIMITS.direct)) return "direct";
  if (within(factor, TIER_LIMITS.close)) return "close";
  if (within(factor, TIER_LIMITS.alive)) return "alive";
  return "out";
}

export function directionOf(guess: number, answer: number): Direction {
  const f = factorOf(guess, answer);
  if (within(f, TIER_LIMITS.bul)) return "exact";
  return guess > answer ? "high" : "low";
}

/** Survival: default ×10, hardcore ×2. */
export function survives(factor: number, tolerance = 10): boolean {
  return within(factor, tolerance);
}

/**
 * Daily score, 0–100, linear in log-error:
 *   ×1 → 100, ×1.1 → 98, ×2 → 85, ×10 → 50, ×100 or worse → 0.
 * ≤×1.02 is always a perfect 100.
 */
export const SCORE_ZERO_DECADES = 2;
export function scoreOf(factor: number): number {
  if (within(factor, TIER_LIMITS.bul)) return 100;
  const s = 100 * (1 - Math.log10(factor) / SCORE_ZERO_DECADES);
  return Math.max(0, Math.min(100, Math.round(s)));
}

export const TIER_EMOJI: Record<Tier, string> = {
  bul: "🎯",
  direct: "🎯",
  close: "🟩",
  alive: "🟨",
  out: "🟥",
};

export const TIER_VERDICT: Record<Tier, string> = {
  bul: "בול!",
  direct: "פגיעה ישירה!",
  close: "כמעט בול!",
  alive: "עדיין במשחק!",
  out: "עפת מהמשחק!",
};

/** Verdict used when a stricter tolerance (hardcore ×2) knocks out an otherwise "alive" guess. */
export function verdictFor(tier: Tier, alive: boolean): string {
  if (!alive) return TIER_VERDICT.out;
  return TIER_VERDICT[tier];
}

export interface Assessment {
  ratio: number;
  factor: number;
  log10Ratio: number;
  tier: Tier;
  direction: Direction;
  score: number;
}

export function assess(guess: number, answer: number): Assessment {
  const ratio = ratioOf(guess, answer);
  const factor = ratio >= 1 ? ratio : 1 / ratio;
  return {
    ratio,
    factor,
    log10Ratio: Math.log10(ratio),
    tier: tierOf(factor),
    direction: directionOf(guess, answer),
    score: scoreOf(factor),
  };
}
