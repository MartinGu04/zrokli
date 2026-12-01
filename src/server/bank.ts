import "server-only";
import bankData from "@/generated/bank.json";
import { DAILY_SIZE, hash32, mulberry32, seededShuffle } from "@/lib/daily";
import type { CategoryId, Difficulty, PublicQuestion, Question, RevealedInfo } from "@/lib/types";

interface Bank {
  version: string;
  builtAt: string;
  questions: Question[];
  schedule: Record<string, string[]>;
}

const bank = bankData as unknown as Bank;
const byId = new Map(bank.questions.map((q) => [q.id, q]));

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

/**
 * Picks the next survival question: unseen first, closest difficulty to the ramp,
 * and a different category from the previous question when possible.
 */
export function pickNext(opts: {
  seen: Set<string>;
  streak: number;
  filter: PoolFilter;
  lastCategory?: string;
  rand?: () => number;
}): { question: Question; exhausted: boolean } | null {
  const rand = opts.rand ?? Math.random;
  const pool = bank.questions.filter((q) => inPool(q, opts.filter));
  if (!pool.length) return null;
  let candidates = pool.filter((q) => !opts.seen.has(q.id));
  const exhausted = candidates.length === 0;
  if (exhausted) candidates = pool;
  const target = targetDifficulty(opts.streak);
  const score = (q: Question) =>
    Math.abs(q.difficulty - target) * 10 + (q.category === opts.lastCategory && opts.filter.categories?.length !== 1 ? 5 : 0);
  const best = Math.min(...candidates.map(score));
  const top = candidates.filter((q) => score(q) === best);
  return { question: top[Math.floor(rand() * top.length)], exhausted };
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
