import { addDays } from "./daily";
import { TIER_LIMITS, within, type Assessment } from "./scoring";
import type { FreeModeId, Stats, Store } from "./storage";
import { CATEGORY_IDS, type CategoryId } from "./types";

export interface Achievement {
  id: string;
  name: string;
  description: string;
  emoji: string;
  test: (s: Stats, ctx: AnswerContext | null) => boolean;
}

export interface AnswerContext {
  category: CategoryId;
  assessment: Assessment;
  alive: boolean;
  mode: FreeModeId | "daily" | "challenge";
  streak: number; // streak after this answer (survival modes)
  hour: number; // local hour
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first", name: "זריקה ראשונה", emoji: "🫳", description: "זרקת את המספר הראשון שלך.", test: (s) => s.answered >= 1 },
  { id: "bul", name: "בול בפוני", emoji: "🎯", description: "ניחוש בטווח של 2% מהתשובה.", test: (s) => s.bul >= 1 },
  { id: "calc", name: "מחשבון אנושי", emoji: "🧮", description: "10 ניחושים בטווח של פי 1.1.", test: (s) => s.direct >= 10 },
  { id: "where", name: "מאיפה הבאת את זה?", emoji: "🛸", description: "פספוס של פי 1,000 או יותר.", test: (s) => s.worstFactor >= 1000 },
  { id: "overconfident", name: "ביטחון עצמי מופרז", emoji: "🦚", description: "ניחשת פי 100 יותר מהתשובה.", test: (_s, c) => !!c && c.assessment.direction === "high" && c.assessment.factor >= 100 },
  { id: "stingy", name: "קמצן", emoji: "🪙", description: "ניחשת פי 100 פחות מהתשובה.", test: (_s, c) => !!c && c.assessment.direction === "low" && c.assessment.factor >= 100 },
  { id: "unstoppable", name: "בלתי ניתן לעצירה", emoji: "🚂", description: "רצף של 15 בזרוק חופשי.", test: (s) => s.bestStreak.free >= 15 },
  { id: "bluff", name: "מלך החרטוטים", emoji: "🤥", description: "שרדת 8 שאלות ברצף, ואף ניחוש לא היה קרוב מפי 2.", test: (s) => s.bestBluffRun >= 8 },
  { id: "israeli", name: "ישראלי מלידה", emoji: "🇮🇱", description: "10 שאלות על ישראל בטווח של פי 2.", test: (s) => (s.byCategory.israel?.close ?? 0) >= 10 },
  { id: "absurd", name: "חובב הזיות", emoji: "🤪", description: "ענית על 25 שאלות הזויות.", test: (s) => (s.byCategory.absurd?.answered ?? 0) >= 25 },
  { id: "hardcore", name: "ללא רחמים", emoji: "💀", description: "רצף של 5 במצב ללא רחמים.", test: (s) => s.bestStreak.hardcore >= 5 },
  { id: "allcats", name: "יודע-כל", emoji: "🦉", description: "ניחוש בטווח פי 2 בכל התחומים: חיות, חלל, אוכל, כסף, ישראל ועוד.", test: (s) => CATEGORY_IDS.every((c) => (s.byCategory[c]?.close ?? 0) > 0) },
  { id: "addict", name: "מכור רשמית", emoji: "🫠", description: "ענית על 100 שאלות.", test: (s) => s.answered >= 100 },
  { id: "addict500", name: "צריך עזרה", emoji: "🛟", description: "ענית על 500 שאלות.", test: (s) => s.answered >= 500 },
  { id: "daily7", name: "שבוע של זריקות", emoji: "📆", description: "7 ימים ברצף של הזריקה היומית.", test: (s) => s.daily.bestStreak >= 7 },
  { id: "daily450", name: "יום מושלם", emoji: "🏆", description: "450 נקודות ומעלה בזריקה היומית.", test: (s) => s.daily.best >= 450 },
  { id: "challenge", name: "מי מתגרה בי?", emoji: "🥊", description: "סיימת אתגר של חבר.", test: (s) => s.challenges >= 1 },
  { id: "owl", name: "ינשוף לילה", emoji: "🦉", description: "זרקת מספר בין חצות לחמש בבוקר.", test: (_s, c) => !!c && c.hour >= 0 && c.hour < 5 },
];

export const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

/** Applies one answer to the stats (pure on a cloned store) and returns newly unlocked achievements. */
export function recordAnswer(store: Store, ctx: AnswerContext, now = Date.now()): { store: Store; unlocked: Achievement[] } {
  const next: Store = structuredClone(store);
  const s = next.stats;
  const a = ctx.assessment;
  const absLog = Math.abs(a.log10Ratio);
  s.answered++;
  s.sumLog += absLog;
  if (within(a.factor, TIER_LIMITS.bul)) s.bul++;
  if (within(a.factor, TIER_LIMITS.direct)) s.direct++;
  if (within(a.factor, TIER_LIMITS.close)) s.close++;
  if (within(a.factor, TIER_LIMITS.alive)) s.survived++;
  if (a.direction === "high") s.high++;
  if (a.direction === "low") s.low++;
  s.worstFactor = Math.max(s.worstFactor, a.factor);

  const c = (s.byCategory[ctx.category] ??= { answered: 0, survived: 0, close: 0, sumLog: 0 });
  c.answered++;
  c.sumLog += absLog;
  if (within(a.factor, TIER_LIMITS.alive)) c.survived++;
  if (within(a.factor, TIER_LIMITS.close)) c.close++;

  if (ctx.mode !== "daily" && ctx.mode !== "challenge") {
    s.bestStreak[ctx.mode] = Math.max(s.bestStreak[ctx.mode], ctx.streak);
    if (ctx.alive && !within(a.factor, TIER_LIMITS.close)) s.bluffRun++;
    else if (!ctx.alive || within(a.factor, TIER_LIMITS.close)) s.bluffRun = 0;
    s.bestBluffRun = Math.max(s.bestBluffRun, s.bluffRun);
  }
  return unlock(next, ctx, now);
}

/** Records a completed daily (once per date). */
export function recordDaily(store: Store, date: string, score: number, now = Date.now()) {
  const next: Store = structuredClone(store);
  const d = next.stats.daily;
  if (d.last === date) return { store: next, unlocked: [] as Achievement[] };
  d.streak = d.last === addDays(date, -1) ? d.streak + 1 : 1;
  d.bestStreak = Math.max(d.bestStreak, d.streak);
  d.last = date;
  d.played++;
  d.total += score;
  d.best = Math.max(d.best, score);
  return unlock(next, null, now);
}

export function recordChallenge(store: Store, now = Date.now()) {
  const next: Store = structuredClone(store);
  next.stats.challenges++;
  return unlock(next, null, now);
}

function unlock(store: Store, ctx: AnswerContext | null, now: number) {
  const unlocked: Achievement[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (store.achievements[ach.id]) continue;
    if (ach.test(store.stats, ctx)) {
      store.achievements[ach.id] = now;
      unlocked.push(ach);
    }
  }
  return { store, unlocked };
}

/** Average error as a multiplier: 10^(mean |log10 ratio|). */
export function averageFactor(sumLog: number, n: number): number | null {
  return n > 0 ? Math.pow(10, sumLog / n) : null;
}
