"use client";

import { useState } from "react";
import { CATEGORIES, CATEGORY_IDS } from "@/lib/types";

const REPO = process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/martingu04/zrokli";

/**
 * Community submissions without a backend: the form builds a pre-filled GitHub issue
 * (label: question-submission). Moderators verify it and import it via
 * `npm run questions:import` as a draft — it goes live only after source verification.
 */
export function SubmitForm() {
  const [f, setF] = useState({ question: "", answer: "", unit: "", category: "absurd", source: "", explanation: "", kind: "fact" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const valid = f.question.trim().length > 10 && f.answer.trim() && /^https:\/\//.test(f.source.trim());
  const payload = {
    category: f.category,
    question: f.question.trim(),
    answer: Number(f.answer.replace(/,/g, "")) || f.answer,
    unit: f.unit.trim(),
    kind: f.kind,
    explanation: f.explanation.trim(),
    sources: [{ title: "", url: f.source.trim(), evidence: [] }],
    origin: "community",
  };
  const body = `### הצעת שאלה לזרוקלי\n\n**שאלה:** ${payload.question}\n**תשובה:** ${f.answer} ${payload.unit}\n**קטגוריה:** ${CATEGORIES[f.category as keyof typeof CATEGORIES].name}\n**מקור:** ${f.source.trim()}\n\n${payload.explanation}\n\n<details><summary>JSON לייבוא</summary>\n\n\`\`\`json\n${JSON.stringify([payload], null, 2)}\n\`\`\`\n</details>`;
  const url = `${REPO}/issues/new?labels=question-submission&title=${encodeURIComponent("הצעת שאלה: " + payload.question.slice(0, 60))}&body=${encodeURIComponent(body)}`;
  const field = "w-full rounded-xl border-2 border-line bg-card-2 px-3 py-2.5 outline-none focus:border-lime";
  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <label className="block">
        <span className="text-sm font-medium text-ink-2">השאלה</span>
        <input className={field} value={f.question} onChange={set("question")} placeholder="כמה ... ?" maxLength={170} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-ink-2">התשובה</span>
          <input className={`${field} num`} dir="ltr" inputMode="decimal" value={f.answer} onChange={set("answer")} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink-2">יחידה</span>
          <input className={field} value={f.unit} onChange={set("unit")} placeholder="ק״מ, ליטר…" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-ink-2">קטגוריה</span>
          <select className={field} value={f.category} onChange={set("category")}>
            {CATEGORY_IDS.map((c) => (
              <option key={c} value={c}>
                {CATEGORIES[c].name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink-2">סוג</span>
          <select className={field} value={f.kind} onChange={set("kind")}>
            <option value="fact">נתון מתועד</option>
            <option value="estimate">הערכה מחושבת</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-ink-2">קישור למקור אמין (חובה)</span>
        <input className={field} dir="ltr" value={f.source} onChange={set("source")} placeholder="https://" />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink-2">הסבר קצר / חישוב</span>
        <textarea className={field} rows={3} value={f.explanation} onChange={set("explanation")} maxLength={480} />
      </label>
      <a
        href={valid ? url : undefined}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={!valid}
        className={`block rounded-xl px-5 py-3 text-center text-lg font-extrabold ${valid ? "bg-lime text-lime-ink" : "cursor-not-allowed bg-card-2 text-ink-3"}`}
      >
        שליחה (נפתח ב-GitHub)
      </a>
      <p className="text-xs text-ink-3">כל הצעה נבדקת ידנית ומול המקור לפני שהיא עולה למשחק. הצעות בלי מקור אמין לא יתפרסמו.</p>
    </form>
  );
}
