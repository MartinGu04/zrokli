import { formatFactor } from "./format";
import type { Assessment, Direction, Tier } from "./scoring";

/** "פי 2.4 יותר מדי" / "פי 3.7 פחות מדי" / "בדיוק בול". */
export function directionText(a: Pick<Assessment, "factor" | "direction">): string {
  if (a.direction === "exact") return "בדיוק על המספר";
  const f = formatFactor(a.factor);
  return a.direction === "high" ? `פי ${f} יותר מדי` : `פי ${f} פחות מדי`;
}

type Bucket = Tier | "wild"; // wild = off by more than ×1000

const REACTIONS: Record<Bucket, Partial<Record<Direction | "any", string[]>>> = {
  bul: {
    any: [
      "בול בפוני!",
      "מי אתה, מחשבון?",
      "רגע, הצצת בתשובות?",
      "זה לא ניחוש, זו נבואה.",
      "ישר לתוך הבול. את זה ממסגרים.",
      "אפשר לסגור את גוגל, יש לנו אותך.",
    ],
  },
  direct: {
    any: [
      "וואלה, יש לך את זה.",
      "פגיעה כירורגית.",
      "עוד סנטימטר ולקחת את כל הקופה.",
      "קרוב בצורה מחשידה.",
      "נשמע כמו מישהו שכבר בדק את זה.",
    ],
  },
  close: {
    high: ["כמעט אחי, כמעט. קצת פחות התלהבות.", "בכיוון! רק נתת קצת יותר מדי גז.", "אינסטינקט טוב, יד קצת כבדה."],
    low: ["כמעט אחי, כמעט. תאמין בעצמך יותר.", "בכיוון! רק היית צנוע מדי.", "קרוב. העולם קצת יותר גדול ממה שחשבת."],
    any: ["יש פה כיוון רציני.", "לא רע בכלל. ממש לא רע."],
  },
  alive: {
    high: [
      "המספר הזה הגיע מהלב, אה?",
      "אופטימיות זה יפה, אבל קצת נסחפת.",
      "הגזמת, אבל בסטייל. ממשיכים.",
      "ניפחת קצת, אבל עדיין בפנים.",
    ],
    low: [
      "קמצנת, אבל נשארת בחיים.",
      "נמוך מדי, אבל עדיין במשחק.",
      "קצת צנוע מדי, אבל זה עובר.",
      "ניחוש בתקציב מצומצם. עברת.",
    ],
    any: ["זרקת מספר וקיווית לטוב. עבד.", "לא יפה, אבל עובד.", "על הגבול, אבל בפנים."],
  },
  out: {
    high: ["היית בכיוון, רק בכוכב לכת אחר.", "זה לא ניחוש, זו פנטזיה.", "קצת התלהבת, לא?"],
    low: ["היה חסר לך כמה אפסים.", "הרבה יותר. הרבה הרבה יותר.", "ניחשת בקטן. המציאות הלכה בגדול."],
    any: ["זרקת מספר וקיווית לטוב. לא הפעם.", "אוי. קורה גם לטובים ביותר."],
  },
  wild: {
    high: ["מאיפה הבאת את המספר הזה?!", "גם האינפלציה בזימבבואה לא עלתה ככה.", "זה כבר לא ניחוש, זה מדע בדיוני."],
    low: ["מאיפה הבאת את המספר הזה?!", "צריך זכוכית מגדלת כדי לראות את הניחוש הזה.", "ממש לא. אפילו לא באותה שכונה."],
  },
};

export function reactionPool(a: Pick<Assessment, "tier" | "direction" | "factor">, alive: boolean): string[] {
  let bucket: Bucket = a.tier;
  if (!alive && a.tier !== "out") bucket = "out"; // hardcore knock-out
  if (a.factor >= 1000) bucket = "wild";
  const entry = REACTIONS[bucket];
  const dir = a.direction === "exact" ? "any" : a.direction;
  return [...(entry[dir] ?? []), ...(entry.any ?? [])];
}

/** Picks a reaction, avoiding the previous one. */
export function pickReaction(
  a: Pick<Assessment, "tier" | "direction" | "factor">,
  alive: boolean,
  rand: () => number = Math.random,
  previous?: string,
): string {
  const pool = reactionPool(a, alive).filter((r) => r !== previous);
  return pool[Math.floor(rand() * pool.length)] ?? "";
}

export function streakLine(streak: number): string {
  if (streak === 0) return "";
  if (streak < 3) return `רצף ${streak}`;
  if (streak < 10) return `רצף ${streak} 🔥`;
  return `רצף ${streak} 🔥🔥`;
}

export const SITE = {
  name: "זרוקלי",
  nameEn: "ZROKLI",
  tagline: "אין לך מושג? זרוק מספר.",
  description:
    "משחק ניחושים מטורף בעברית: כמה שניצלים צריך כדי להגיע לירח? כמה יונים שוקלות כמו אוטובוס? זרקו מספר, תראו כמה רחוקים הייתם, ותאתגרו חברים.",
};

export function siteUrl(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return (env || "https://zrokli.vercel.app").replace(/\/$/, "");
}
