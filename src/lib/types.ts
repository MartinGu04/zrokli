import type { Assessment } from "./scoring";

export const CATEGORIES = {
  absurd: { name: "הזוי", emoji: "🤪", target: 350 },
  everyday: { name: "יומיום", emoji: "🛒", target: 250 },
  israel: { name: "ישראל", emoji: "🇮🇱", target: 200 },
  body: { name: "גוף האדם", emoji: "🫀", target: 200 },
  animals: { name: "חיות", emoji: "🐘", target: 200 },
  space: { name: "מדע וחלל", emoji: "🪐", target: 200 },
  food: { name: "אוכל ושתייה", emoji: "🍕", target: 150 },
  tech: { name: "טכנולוגיה ואינטרנט", emoji: "📱", target: 150 },
  money: { name: "כסף וכלכלה", emoji: "💸", target: 150 },
  world: { name: "גאוגרפיה והיסטוריה", emoji: "🌍", target: 150 },
} as const;

export type CategoryId = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];

export function isCategory(s: unknown): s is CategoryId {
  return typeof s === "string" && s in CATEGORIES;
}

export type Difficulty = 1 | 2 | 3;
export type QuestionKind = "fact" | "estimate";
export type QuestionStatus = "draft" | "reviewed" | "published" | "rejected";

export interface Source {
  title: string;
  url: string;
  /** Exact snippets that must appear in the fetched source for automated verification. */
  evidence?: string[];
}

/** Full question record as authored in content/questions/*.json. Server-side only. */
export interface Question {
  id: string;
  status: QuestionStatus;
  category: CategoryId;
  difficulty: Difficulty;
  question: string;
  unit: string;
  answer: number;
  kind: QuestionKind;
  explanation: string;
  calculation?: string[];
  assumptions?: string[];
  sources: Source[];
  year?: number;
  tags?: string[];
  origin?: "editorial" | "community";
  /** Human note when a value was verified by reading the source (parser can't, e.g. "a fifth"). */
  manualCheck?: string;
}

/** What the client sees before answering. No answer, no explanation. */
export interface PublicQuestion {
  id: string;
  category: CategoryId;
  difficulty: Difficulty;
  question: string;
  unit: string;
}

/** Revealed after a guess. */
export interface RevealedInfo {
  id: string;
  answer: number;
  unit: string;
  kind: QuestionKind;
  explanation: string;
  calculation?: string[];
  assumptions?: string[];
  sources: { title: string; url: string }[];
  year?: number;
}

export interface Reveal extends RevealedInfo {
  guess: number;
  assessment: Assessment;
}
