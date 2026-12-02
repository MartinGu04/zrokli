/**
 * Versioned, defensive localStorage for anonymous progress.
 * Every read is validated; corrupt data is backed up and replaced with defaults.
 */
import type { CategoryId, PublicQuestion, Reveal } from "./types";

export const STORAGE_KEY = "zrokli:v1";
export const STORAGE_VERSION = 1;

export type FreeModeId = "free" | "hardcore" | "absurd" | "israel";

export interface CategoryStats {
  answered: number;
  survived: number; // within ×10
  close: number; // within ×2
  sumLog: number; // sum of |log10(ratio)|
}

export interface Stats {
  answered: number;
  bul: number; // ≤×1.02
  direct: number; // ≤×1.1 (includes bul)
  close: number; // ≤×2 (includes direct)
  survived: number; // ≤×10
  sumLog: number;
  high: number;
  low: number;
  worstFactor: number;
  runs: number;
  bestStreak: Record<FreeModeId, number>;
  bluffRun: number; // current run of survivals without any guess ≤×2
  bestBluffRun: number;
  byCategory: Partial<Record<CategoryId, CategoryStats>>;
  daily: { played: number; streak: number; bestStreak: number; last?: string; best: number; total: number };
  challenges: number;
}

export interface FreeRunState {
  mode: FreeModeId;
  streak: number;
  question: PublicQuestion;
  /** A revealed-but-not-advanced question survives reloads, so refresh can't skip a loss. */
  reveal?: Reveal;
  alive?: boolean;
}

export interface RunState {
  kind: "daily" | "challenge";
  token: string;
  set: string;
  date?: string;
  number?: number;
  questions: PublicQuestion[];
  reveals: Reveal[];
  result?: { token: string; score: number; emoji: string; scores: number[] };
  /** For received challenges: the opponent's signed result token. */
  opponent?: string;
  startedAt: number;
}

export interface Store {
  version: 1;
  settings: {
    /** Legacy (v1.0) single switch; superseded by the fields below. */
    sound: boolean;
    fxVolume: number; // 0..1
    musicVolume: number; // 0..1
    muted: boolean;
    audioHintShown?: boolean;
    theme: "system" | "dark" | "light";
    name?: string;
  };
  stats: Stats;
  achievements: Record<string, number>;
  seen: Record<string, string[]>; // per pool
  free?: FreeRunState;
  runs: Record<string, RunState>; // "daily:2026-12-01", "challenge:<set>"
}

export function emptyStats(): Stats {
  return {
    answered: 0,
    bul: 0,
    direct: 0,
    close: 0,
    survived: 0,
    sumLog: 0,
    high: 0,
    low: 0,
    worstFactor: 1,
    runs: 0,
    bestStreak: { free: 0, hardcore: 0, absurd: 0, israel: 0 },
    bluffRun: 0,
    bestBluffRun: 0,
    byCategory: {},
    daily: { played: 0, streak: 0, bestStreak: 0, best: 0, total: 0 },
    challenges: 0,
  };
}

export function emptyStore(): Store {
  return {
    version: STORAGE_VERSION,
    settings: { sound: true, fxVolume: 0.8, musicVolume: 0.4, muted: false, theme: "system" },
    stats: emptyStats(),
    achievements: {},
    seen: {},
    runs: {},
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** Validates and repairs a parsed blob. Unknown/invalid fields fall back to defaults. */
export function migrate(raw: unknown): Store {
  const base = emptyStore();
  if (!isObj(raw)) return base;
  // Future: if (raw.version === 1) raw = migrateV1toV2(raw) ...
  if (raw.version !== STORAGE_VERSION) return base;

  const s = isObj(raw.settings) ? raw.settings : {};
  const vol = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
  base.settings = {
    sound: s.sound !== false,
    fxVolume: vol(s.fxVolume, 0.8),
    musicVolume: vol(s.musicVolume, 0.4),
    muted: s.muted === true,
    audioHintShown: s.audioHintShown === true,
    theme: s.theme === "dark" || s.theme === "light" ? s.theme : "system",
    name: typeof s.name === "string" ? s.name.slice(0, 16) : undefined,
  };

  if (isObj(raw.stats)) {
    const st = raw.stats;
    const d = base.stats;
    for (const k of ["answered", "bul", "direct", "close", "survived", "sumLog", "high", "low", "runs", "bluffRun", "bestBluffRun", "challenges"] as const) {
      d[k] = num(st[k]);
    }
    d.worstFactor = num(st.worstFactor, 1);
    if (isObj(st.bestStreak)) for (const m of Object.keys(d.bestStreak) as FreeModeId[]) d.bestStreak[m] = num(st.bestStreak[m]);
    if (isObj(st.byCategory)) {
      for (const [cat, v] of Object.entries(st.byCategory)) {
        if (isObj(v)) d.byCategory[cat as CategoryId] = { answered: num(v.answered), survived: num(v.survived), close: num(v.close), sumLog: num(v.sumLog) };
      }
    }
    if (isObj(st.daily)) {
      const dd = st.daily;
      d.daily = {
        played: num(dd.played),
        streak: num(dd.streak),
        bestStreak: num(dd.bestStreak),
        best: num(dd.best),
        total: num(dd.total),
        last: typeof dd.last === "string" ? dd.last : undefined,
      };
    }
  }
  if (isObj(raw.achievements)) for (const [k, v] of Object.entries(raw.achievements)) if (typeof v === "number") base.achievements[k] = v;
  if (isObj(raw.seen)) {
    for (const [k, v] of Object.entries(raw.seen)) if (Array.isArray(v)) base.seen[k] = v.filter((x): x is string => typeof x === "string").slice(-5000);
  }
  if (isObj(raw.free) && isObj(raw.free.question) && typeof raw.free.question.id === "string") {
    base.free = raw.free as unknown as FreeRunState;
  }
  if (isObj(raw.runs)) {
    for (const [k, v] of Object.entries(raw.runs)) {
      if (isObj(v) && typeof v.token === "string" && Array.isArray(v.questions) && Array.isArray(v.reveals)) {
        base.runs[k] = v as unknown as RunState;
      }
    }
  }
  return base;
}

/** Keep only the last ~30 runs so storage stays small. */
export function pruneRuns(store: Store): Store {
  const entries = Object.entries(store.runs).sort((a, b) => (b[1].startedAt ?? 0) - (a[1].startedAt ?? 0));
  store.runs = Object.fromEntries(entries.slice(0, 30));
  return store;
}

export function loadStore(storage: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): Store {
  if (!storage) return emptyStore();
  let text: string | null = null;
  try {
    text = storage.getItem(STORAGE_KEY);
  } catch {
    return emptyStore();
  }
  if (!text) return emptyStore();
  try {
    return migrate(JSON.parse(text));
  } catch {
    try {
      storage.setItem(STORAGE_KEY + ":corrupt", text.slice(0, 100_000));
    } catch {
      /* ignore */
    }
    return emptyStore();
  }
}

export function saveStore(store: Store, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(pruneRuns(store)));
  } catch {
    /* quota or private mode: game still works in-memory */
  }
}
