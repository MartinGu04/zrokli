import { CATEGORIES, type CategoryId } from "./types";

/** All share texts are spoiler-free: no answers, no guesses — only tiers and scores. */

export function pad3(n: number) {
  return String(n).padStart(3, "0");
}

export function dailyShareText(o: { number: number; emoji: string; score: number; url: string }) {
  return [`זרוקלי #${pad3(o.number)}`, "", [...o.emoji].join(" ").replace(/\s+/g, " "), "", `${o.score}/500 נקודות`, "נראה אותך עוקף אותי!", o.url].join("\n");
}

export function streakShareText(o: { streak: number; modeName: string; url: string }) {
  const fire = o.streak >= 10 ? " 🔥🔥" : o.streak >= 3 ? " 🔥" : "";
  return [`זרוקלי · ${o.modeName}`, `רצף של ${o.streak} ניחושים בלי לעוף${fire}`, "אין לך מושג? זרוק מספר.", o.url].join("\n");
}

export function questionShareText(o: { question: string; category: CategoryId; emoji?: string; url: string }) {
  const lines = [`${CATEGORIES[o.category].emoji} ${o.question}`];
  lines.push(o.emoji ? `אני זרקתי ${o.emoji}. מה אתה אומר?` : "יש לך מושג? זרוק מספר.");
  lines.push(o.url);
  return lines.join("\n");
}

export function challengeShareText(o: { name?: string; score: number; emoji: string; url: string }) {
  return [
    "זרוקלי · זרוק על חבר 🥊",
    "",
    [...o.emoji].join(" ").replace(/\s+/g, " "),
    `${o.name ? o.name + ":" : "התוצאה שלי:"} ${o.score}/500 על 5 שאלות.`,
    "אותן שאלות בדיוק. תעקוף?",
    o.url,
  ].join("\n");
}

export function recordShareText(o: { best: number; answered: number; avg?: string; url: string }) {
  return [`השיאים שלי בזרוקלי 📈`, `רצף שיא: ${o.best}`, `שאלות שעניתי: ${o.answered}`, ...(o.avg ? [`טעות ממוצעת: פי ${o.avg}`] : []), o.url].join("\n");
}
