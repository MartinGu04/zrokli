import "server-only";
import { DAILY_SIZE, dailyNumber, hash32, isDateKey, jerusalemDateKey, mulberry32 } from "@/lib/daily";
import { assess, TIER_EMOJI } from "@/lib/scoring";
import type { PublicQuestion, Reveal } from "@/lib/types";
import { dailyIds, decodeSet, encodeSet, getQuestion, pickSet, toPublic, toRevealed } from "./bank";
import { sign, verify } from "./sign";

export type RunKind = "daily" | "challenge";

interface RunPayload {
  v: 1;
  k: RunKind;
  d?: string; // daily date key
  s: string; // set code
  g: number[]; // guesses so far
}

export interface ResultPayload {
  v: 1;
  k: RunKind;
  d?: string;
  s: string;
  sc: number; // total score 0..500
  e: string; // per-question emoji
  p: number[]; // per-question scores
  n?: string; // optional player nickname
}

const RUN = "run";
const RESULT = "result";

export function sanitizeName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const clean = raw
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f<>{}\[\]\\/@#*_`|~^$]/g, "")
    .replace(/https?:|www\./gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
  return clean || undefined;
}

export function startRun(opts: { kind: "daily"; now?: Date } | { kind: "challenge"; set?: string }):
  | { token: string; kind: RunKind; date?: string; number?: number; set: string; questions: PublicQuestion[] }
  | { error: string } {
  let ids: string[] | null;
  let date: string | undefined;
  if (opts.kind === "daily") {
    date = jerusalemDateKey(opts.now);
    ids = dailyIds(date);
  } else if (opts.set) {
    ids = decodeSet(opts.set);
    if (!ids) return { error: "האתגר הזה לא תקין או שהשאלות בו כבר לא קיימות." };
  } else {
    ids = pickSet(mulberry32(hash32(String(Math.random()) + Date.now())));
  }
  const set = encodeSet(ids);
  const payload: RunPayload = { v: 1, k: opts.kind, d: date, s: set, g: [] };
  return {
    token: sign(payload, RUN),
    kind: opts.kind,
    date,
    number: date ? dailyNumber(date) : undefined,
    set,
    questions: ids.map((id) => toPublic(getQuestion(id)!)),
  };
}

export function answerRun(token: unknown, guess: number, name?: unknown):
  | { error: string; status: number }
  | { reveal: Reveal; index: number; token: string; done: boolean; result?: { token: string; payload: ResultPayload } } {
  const run = verify<RunPayload>(token, RUN);
  if (!run || run.v !== 1 || !Array.isArray(run.g)) return { error: "ריצה לא תקינה. נסו לרענן.", status: 400 };
  if (run.d !== undefined && !isDateKey(run.d)) return { error: "ריצה לא תקינה.", status: 400 };
  const ids = decodeSet(run.s);
  if (!ids) return { error: "השאלות של הריצה הזאת כבר לא זמינות.", status: 410 };
  const index = run.g.length;
  if (index >= DAILY_SIZE) return { error: "הריצה כבר הסתיימה.", status: 409 };
  const q = getQuestion(ids[index])!;
  const guesses = [...run.g, guess];
  const next: RunPayload = { ...run, g: guesses };
  const reveal: Reveal = { ...toRevealed(q), guess, assessment: assess(guess, q.answer) };
  const done = guesses.length === DAILY_SIZE;
  let result: { token: string; payload: ResultPayload } | undefined;
  if (done) {
    const scores = ids.map((id, i) => assess(guesses[i], getQuestion(id)!.answer));
    const payload: ResultPayload = {
      v: 1,
      k: run.k,
      d: run.d,
      s: run.s,
      sc: scores.reduce((a, s) => a + s.score, 0),
      p: scores.map((s) => s.score),
      e: scores.map((s) => TIER_EMOJI[s.tier]).join(""),
      n: sanitizeName(name),
    };
    result = { token: sign(payload, RESULT), payload };
  }
  return { reveal, index, token: sign(next, RUN), done, result };
}

export function readResult(token: unknown): ResultPayload | null {
  const r = verify<ResultPayload>(token, RESULT, 1024);
  if (!r || r.v !== 1 || typeof r.sc !== "number" || typeof r.s !== "string") return null;
  return r;
}
