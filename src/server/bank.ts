import "server-only";
import bankData from "@/generated/bank.json";
import { DAILY_SIZE, hash32, mulberry32, seededShuffle } from "@/lib/daily";
import { anchorsOf } from "@/lib/anchors";
import type { CategoryId, Difficulty, PublicQuestion, Question, QuestionStyle, RevealedInfo } from "@/lib/types";

interface Bank {
  version: string;
  builtAt: string;
  questions: Question[];
  schedule: Record<string, string[]>;
}

const bank = bankData as unknown as Bank;
const byId = new Map(bank.questions.map((q) => [q.id, q]));
const anchorMap = new Map(bank.questions.map((q) => [q.id, anchorsOf(q.question)]));

/**
 * Editorial voice in free play: ZROKLI is weird first. Absurd hypotheticals are drawn more
 * often than their share of the bank; "other" (plain trivia) a bit less.
 */
export const STYLE_WEIGHT: Record<QuestionStyle, number> = { absurd: 1.7, surprising: 1, everyday: 1, other: 0.6 };
/** How many recent questions are checked for a repeated anchor (Moon, Kinneret, …). */
export const ANCHOR_WINDOW = 8;

export const BANK_VERSION = bank.version;
export const ID_RE = /^[a-z]+-\d{3,4}$/;

export function allQuestions(): readonly Question[] {
  return bank.questions;
}

export function getQuestion(id: unknown): Question | undefined {
  return typeof id === "string" && ID_RE.test(id) ? byId.get(id) : undefined;
}

export function toPublic(q: Question): PublicQuestion {
  return { id: q.id, category: q.category, difficulty: q.difficulty, question: q.question, unit: q.unit };
}

export function toRevealed(q: Question): RevealedInfo {
  return {
    id: q.id,
    answer: q.answer,
    unit: q.unit,
    kind: q.kind,
    explanation: q.explanation,
    calculation: q.calculation,
    assumptions: q.assumptions,
    sources: q.sources.map((s) => ({ title: s.title, url: s.url })),
    year: q.year,
  };
}

/** Difficulty ramp for survival runs: 3 easy, 5 medium, then hard. */
export function targetDifficulty(streak: number): Difficulty {
  if (streak < 3) return 1;
  if (streak < 8) return 2;
  return 3;
}

export type PoolFilter = { categories?: CategoryId[] };

function inPool(q: Question, f: PoolFilter): boolean {
  return !f.categories || f.categories.includes(q.category);
}

export function poolSize(f: PoolFilter): number {
  return bank.questions.filter((q) => inPool(q, f)).length;
}

/** Relative weight of a question for the current streak: difficulty is a soft bias, never a filter. */
export function difficultyWeight(difficulty: number, streak: number): number {
  const target = targetDifficulty(streak);
  const d = Math.abs(difficulty - target);
  return d === 0 ? 1 : d === 1 ? 0.45 : 0.15;
}

/**
 * Picks the next survival question by weighted random sampling over the WHOLE eligible pool.
 *
 * - Unseen questions only, until the pool is exhausted; after that, everything except the
 *   most recently seen ones (so a recycled bank never repeats back-to-back).
 * - Difficulty ramps softly (easy → hard) but every difficulty stays possible.
 * - Questions from the last couple of categories are down-weighted, never excluded, so there
 *   are no category streaks and no predictable alternation.
 * - Absurd hypotheticals are favoured (STYLE_WEIGHT) and always open a session.
 * - A recurring comparison object (Moon, Kinneret, Eiffel…) is strongly down-weighted while
 *   it is still in the last ANCHOR_WINDOW questions.
 * - Uses an unseeded random source: every session, device and refresh gets an independent draw.
 */
export function pickNext(opts: {
  seen: Set<string>;
  recent?: string[]; // most recent ids, oldest → newest
  streak: number;
  filter: PoolFilter;
  lastCategory?: string;
  recentCategories?: string[];
  /** First draw of a fresh run: restrict to absurd questions. */
  opening?: boolean;
  rand?: () => number;
}): { question: Question; exhausted: boolean } | null {
  const rand = opts.rand ?? Math.random;
  const pool = bank.questions.filter((q) => inPool(q, opts.filter));
  if (!pool.length) return null;
  let candidates = pool.filter((q) => !opts.seen.has(q.id));
  const exhausted = candidates.length === 0;
  if (exhausted) {
    const keepOut = new Set((opts.recent ?? []).slice(-Math.min(60, Math.floor(pool.length / 2))));
    candidates = pool.filter((q) => !keepOut.has(q.id));
    if (!candidates.length) candidates = pool;
  }
  // The very first question of a session is always an absurd one: it sets the tone.
  if (opts.opening) {
    const absurd = candidates.filter((q) => q.style === "absurd");
    if (absurd.length) candidates = absurd;
  }
  const recentCats = new Set([...(opts.recentCategories ?? []), ...(opts.lastCategory ? [opts.lastCategory] : [])]);
  const recentAnchors = new Set((opts.recent ?? []).slice(-ANCHOR_WINDOW).flatMap((id) => anchorMap.get(id) ?? []));
  const weights = candidates.map(
    (q) =>
      difficultyWeight(q.difficulty, opts.streak) *
      (recentCats.has(q.category) ? 0.35 : 1) *
      (q.style ? STYLE_WEIGHT[q.style] : 1) *
      ((anchorMap.get(q.id) ?? []).some((a) => recentAnchors.has(a)) ? 0.08 : 1),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let k = 0; k < candidates.length; k++) {
    r -= weights[k];
    if (r <= 0) return { question: candidates[k], exhausted };
  }
  return { question: candidates[candidates.length - 1], exhausted };
}

const RAMP: Difficulty[] = [1, 1, 2, 2, 3];

/** Picks a set of 5 with a gentle difficulty ramp and no repeated categories when possible. */
export function pickSet(rand: () => number, exclude: Set<string> = new Set()): string[] {
  const shuffled = seededShuffle(
    bank.questions.filter((q) => !exclude.has(q.id)),
    rand,
  );
  const chosen: Question[] = [];
  for (const d of RAMP) {
    const usedCats = new Set(chosen.map((q) => q.category));
    const pick =
      shuffled.find((q) => !chosen.includes(q) && q.difficulty === d && !usedCats.has(q.category)) ??
      shuffled.find((q) => !chosen.includes(q) && q.difficulty === d) ??
      shuffled.find((q) => !chosen.includes(q));
    if (pick) chosen.push(pick);
  }
  return chosen.map((q) => q.id);
}

/** Today's daily questions. Uses the frozen schedule; falls back to a date-seeded pick. */
export function dailyIds(dateKey: string): string[] {
  const scheduled = bank.schedule[dateKey];
  if (scheduled && scheduled.length === DAILY_SIZE && scheduled.every((id) => byId.has(id))) return scheduled;
  return pickSet(mulberry32(hash32("zrokli-daily:" + dateKey)));
}

/** Challenge set codes are just the question ids; they reveal nothing about answers. */
export function encodeSet(ids: string[]): string {
  return ids.join(".");
}

export function decodeSet(code: unknown): string[] | null {
  if (typeof code !== "string" || code.length > 120) return null;
  const ids = code.split(".");
  if (ids.length !== DAILY_SIZE || new Set(ids).size !== ids.length) return null;
  return ids.every((id) => byId.has(id)) ? ids : null;
}
