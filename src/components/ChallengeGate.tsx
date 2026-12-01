"use client";

import { useState } from "react";
import { setStore, useHydrated, useStore } from "./store";
import { RunPlay, type Opponent } from "./RunPlay";

/** Intro for friend challenges: optional nickname, then the same 5 questions for everyone. */
export function ChallengeGate({ set, opponent }: { set?: string; opponent?: Opponent }) {
  const store = useStore();
  const hydrated = useHydrated();
  const [started, setStarted] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const existing = set ? store.runs[`challenge:${set}`] : undefined;

  if (!hydrated) return <div className="h-80 animate-pulse rounded-[28px] bg-card" />;
  if (started || existing) return <RunPlay kind="challenge" set={set} opponent={opponent} />;

  const value = name ?? store.settings.name ?? "";
  const start = () => {
    setStore((s) => ({ ...s, settings: { ...s.settings, name: value.trim().slice(0, 16) || undefined } }));
    setStarted(true);
  };

  return (
    <section className="anim-rise rounded-[28px] border border-line bg-card p-6 shadow-[var(--shadow)] sm:p-8">
      <p className="text-5xl" aria-hidden>
        🥊
      </p>
      {opponent ? (
        <>
          <h1 className="mt-3 text-3xl font-black tracking-tight">
            {opponent.name ? `אתגר מאת ${opponent.name}` : "קיבלת אתגר"}
          </h1>
          <p className="mt-2 text-lg text-ink-2">
            התוצאה לנצח: <b className="num text-ink">{opponent.score}/500</b> על 5 שאלות. אתה מקבל בדיוק את אותן שאלות.
          </p>
          <p className="mt-2 text-2xl tracking-widest">{[...opponent.emoji].join("")}</p>
        </>
      ) : (
        <>
          <h1 className="mt-3 text-3xl font-black tracking-tight">זרוק על חבר</h1>
          <p className="mt-2 text-lg text-ink-2">5 שאלות אקראיות. אתה עונה, שולח לינק, והחבר מקבל בדיוק את אותן שאלות. מי שמתקרב יותר – מנצח.</p>
        </>
      )}
      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        <label className="block text-sm font-medium text-ink-2" htmlFor="nick">
          איך לקרוא לך? (לא חובה)
        </label>
        <input
          id="nick"
          value={value}
          onChange={(e) => setName(e.target.value)}
          maxLength={16}
          autoFocus
          autoComplete="nickname"
          placeholder="למשל: דני"
          className="w-full rounded-xl border-2 border-line bg-card-2 px-4 py-3 text-lg outline-none focus:border-lime"
        />
        <button type="submit" className="w-full rounded-xl bg-lime px-5 py-3 text-lg font-extrabold text-lime-ink">
          {opponent ? "קבל את האתגר" : "יאללה, מתחילים"} <span className="ms-2 text-xs font-medium opacity-60">Enter ↵</span>
        </button>
      </form>
      <p className="mt-4 text-xs text-ink-3">בלי הרשמה. התוצאה נחתמת בשרת, כך שאי אפשר לזייף ניקוד בלינק.</p>
    </section>
  );
}
