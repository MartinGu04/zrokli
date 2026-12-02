/** Daily challenge calendar. Days roll over at midnight Asia/Jerusalem (DST-aware via Intl). */

export const DAILY_TZ = "Asia/Jerusalem";
/** Daily #1. */
export const LAUNCH_DATE = "2026-12-01";
export const DAILY_SIZE = 5;

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: DAILY_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: DAILY_TZ,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** "YYYY-MM-DD" in Jerusalem for the given instant. */
export function jerusalemDateKey(now: Date = new Date()): string {
  return dateFmt.format(now);
}

export function isDateKey(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

function dayIndex(key: string): number {
  return Math.round(Date.parse(key + "T00:00:00Z") / 86_400_000);
}

/** Daily number: LAUNCH_DATE is #1. */
export function dailyNumber(key: string): number {
  return dayIndex(key) - dayIndex(LAUNCH_DATE) + 1;
}

export function addDays(key: string, days: number): string {
  return new Date((dayIndex(key) + days) * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Milliseconds until the Jerusalem date changes. Found by probing forward, so it is
 * correct across DST transitions (23h / 25h days).
 */
export function msUntilNextDaily(now: Date = new Date()): number {
  const key = jerusalemDateKey(now);
  const [h, m, s] = timeFmt.format(now).split(":").map(Number);
  const elapsed = (h * 3600 + m * 60 + s) * 1000 + now.getMilliseconds();
  let guess = 86_400_000 - elapsed; // correct on normal days
  // Adjust for DST days: step in 1-hour increments until the key flips exactly.
  for (const delta of [0, -3_600_000, 3_600_000]) {
    const t = guess + delta;
    if (t <= 0) continue;
    const before = jerusalemDateKey(new Date(now.getTime() + t - 1000));
    const after = jerusalemDateKey(new Date(now.getTime() + t));
    if (before === key && after !== key) return t;
  }
  return Math.max(1000, guess);
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Deterministic 32-bit hash (FNV-1a). */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small seeded PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], rand: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
