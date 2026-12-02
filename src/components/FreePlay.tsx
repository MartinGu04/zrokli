"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { recordAnswer, type Achievement } from "@/lib/achievements";
import { pickReaction } from "@/lib/copy";
import { survives, TIER_EMOJI, type Tier } from "@/lib/scoring";
import { questionShareText, streakShareText } from "@/lib/shareText";
import { FREE_MODE_INFO } from "@/lib/modes";
import type { FreeModeId } from "@/lib/storage";
import type { PublicQuestion, Reveal } from "@/lib/types";
import { celebrate } from "./celebrate";
import { api, ApiError } from "./client-api";
import type { GuessInputHandle } from "./GuessInput";
import { QuestionStage, type Phase } from "./QuestionStage";
import { origin } from "./share";
import { ShareButtons } from "./ShareButtons";
import { sfx } from "./sound";
import { getStore, setStore, useHydrated, useStore } from "./store";
import { toast } from "./Toasts";
import { useEnterToAdvance } from "./useEnter";


/** Achievement toasts land after the verdict sound so the two never collide. */
export function announceUnlocks(unlocked: Achievement[], delay = 1400) {
  unlocked.forEach((a, i) =>
    setTimeout(() => {
      toast(`הישג חדש: ${a.name}`, a.emoji);
      sfx.achievement();
    }, delay + i * 800),
  );
}

/** Verdict sound + celebration, fired the instant the marker lands. */
export function landEffects(tier: Tier, alive: boolean, factor: number) {
  sfx.result(tier, alive, factor);
  if (!alive) return;
  if (tier === "bul") void celebrate("bul");
  else if (tier === "direct") void celebrate("direct");
}

export function FreePlay({ mode, first }: { mode: FreeModeId; first?: PublicQuestion }) {
  const info = FREE_MODE_INFO[mode];
  const store = useStore();
  const hydrated = useHydrated();
  const [phase, setPhase] = useState<Phase>("loading");
  const [question, setQuestion] = useState<PublicQuestion | null>(first ?? null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [streak, setStreak] = useState(0);
  const [alive, setAlive] = useState(true);
  const [reaction, setReaction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [landed, setLanded] = useState(false);
  const [animate, setAnimate] = useState(true);
  const [newRecord, setNewRecord] = useState(false);
  const prefetch = useRef<Promise<PublicQuestion> | null>(null);
  const inputRef = useRef<GuessInputHandle>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const proxyRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const recordAnnounced = useRef(false);
  const recentCats = useRef<string[]>([]);
  const pendingRecord = useRef(false);

  const persist = useCallback(
    (q: PublicQuestion, s: number, r?: Reveal, a?: boolean) => setStore((st) => ({ ...st, free: { mode, streak: s, question: q, reveal: r, alive: a } })),
    [mode],
  );

  const fetchNext = useCallback(
    async (s: number, last?: string, opening = false): Promise<PublicQuestion> => {
      const seen = getStore().seen[info.pool] ?? [];
      const res = await api.next({ mode, seen, streak: s, last, recentCats: recentCats.current, opening });
      // bank exhausted: start a new cycle but remember the most recent ones so they don't repeat right away
      if (res.exhausted) setStore((st) => ({ ...st, seen: { ...st.seen, [info.pool]: (st.seen[info.pool] ?? []).slice(-60) } }));
      recentCats.current = [...recentCats.current, res.question.category].slice(-3);
      return res.question;
    },
    [mode, info.pool],
  );

  const showQuestion = useCallback(
    (q: PublicQuestion, s: number) => {
      setQuestion(q);
      setReveal(null);
      setError(null);
      setLanded(false);
      setAnimate(true);
      setNewRecord(false);
      setPhase("asking");
      persist(q, s);
    },
    [persist],
  );

  // Start once storage is available. Every visit/refresh draws a NEW random question:
  // - an answered question that survived keeps its streak (same as pressing "next");
  // - a revealed loss stays lost (streak 0);
  // - an unanswered question abandoned mid-streak forfeits the streak, so refreshing can't skip a hard one.
  useEffect(() => {
    if (!hydrated || started.current) return;
    started.current = true;
    const saved = getStore().free;
    let s0 = 0;
    if (saved && saved.mode === mode) {
      if (saved.reveal && saved.alive) s0 = saved.streak;
      else if (saved.reveal || saved.streak > 0) {
        setStore((st) => ({ ...st, stats: { ...st.stats, runs: st.stats.runs + 1 } }));
        if (!saved.reveal && saved.streak > 0) setTimeout(() => toast(`רענון באמצע רצף מתחיל רצף חדש. השיא שלך נשמר.`, "🔄"), 400);
      }
      if (saved.question?.category) recentCats.current = [saved.question.category];
    }
    setStreak(s0);
    if (first) {
      showQuestion(first, s0);
      return;
    }
    // a fresh run opens with an absurd question; a continued streak just carries on
    fetchNext(s0, saved?.question?.category, s0 === 0)
      .then((q) => showQuestion(q, s0))
      .catch((e) => setFatal(e instanceof ApiError ? e.message : "משהו השתבש"));
  }, [hydrated, mode, first, fetchNext, showQuestion]);

  const submit = async (raw: string) => {
    if (!question || phase !== "asking") return;
    setPhase("submitting");
    setError(null);
    sfx.submit();
    try {
      const { reveal: r } = await api.reveal({ id: question.id, guess: raw });
      const ok = survives(r.assessment.factor, info.tolerance);
      const s = ok ? streak + 1 : streak;
      const prevBest = getStore().stats.bestStreak[mode];
      const { unlocked } = (() => {
        let unlockedList: Achievement[] = [];
        setStore((st) => {
          const res = recordAnswer(st, { category: question.category, assessment: r.assessment, alive: ok, mode, streak: s, hour: new Date().getHours() });
          unlockedList = res.unlocked;
          const seen = [...(res.store.seen[info.pool] ?? []).filter((id) => id !== question.id), question.id];
          return { ...res.store, seen: { ...res.store.seen, [info.pool]: seen }, free: { mode, streak: s, question, reveal: r, alive: ok } };
        });
        return { unlocked: unlockedList };
      })();
      setNewRecord(!ok && streak > 0 && streak > prevBest);
      // Announce a new personal best once per run, the moment it is first beaten.
      const beatRecord = ok && prevBest >= 3 && s > prevBest && !recordAnnounced.current;
      if (beatRecord) {
        recordAnnounced.current = true;
        pendingRecord.current = true;
      }
      setReveal(r);
      setAlive(ok);
      setStreak(s);
      setReaction((prev) => pickReaction(r.assessment, ok, Math.random, prev));
      setLanded(false);
      setAnimate(true);
      setPhase("revealed");
      announceUnlocks(unlocked, beatRecord ? 2200 : 1400);
      prefetch.current = fetchNext(ok ? s : 0, question.category, !ok);
      prefetch.current.catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "משהו השתבש");
      setPhase("asking");
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const onLanded = () => {
    setLanded(true);
    if (reveal) {
      landEffects(alive ? reveal.assessment.tier : "out", alive, reveal.assessment.factor);
      if (pendingRecord.current) {
        pendingRecord.current = false;
        setTimeout(() => {
          sfx.record();
          toast(`שיא אישי חדש: רצף ${streak}!`, "🏆");
        }, 900);
      }
    }
    setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 30);
  };

  const next = async () => {
    if (phase !== "revealed" || !landed || !question) return;
    proxyRef.current?.focus({ preventScroll: true }); // keeps the mobile keyboard open
    sfx.next();
    const s = alive ? streak : 0;
    if (!alive) {
      recordAnnounced.current = false;
      setStreak(0);
      setStore((st) => ({ ...st, stats: { ...st.stats, runs: st.stats.runs + 1 } }));
    }
    setPhase("loading");
    setQuestion(null);
    try {
      const q = await (prefetch.current ?? fetchNext(s, question.category, !alive));
      prefetch.current = null;
      showQuestion(q, s);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      prefetch.current = null;
      setFatal(e instanceof ApiError ? e.message : "משהו השתבש");
    }
  };

  const best = Math.max(store.stats.bestStreak[mode], alive ? streak : 0);
  const url = question ? `${origin()}/q/${question.id}` : origin();
  const emoji = reveal ? TIER_EMOJI[alive ? reveal.assessment.tier : "out"] : undefined;

  useEnterToAdvance(phase === "revealed" && landed, () => void next(), nextRef);

  if (fatal)
    return (
      <div className="rounded-3xl border border-line bg-card p-6 text-center">
        <p className="text-lg font-bold">אופס. {fatal}</p>
        <button className="mt-4 rounded-xl bg-lime px-5 py-2.5 font-bold text-lime-ink" onClick={() => location.reload()}>
          לנסות שוב
        </button>
      </div>
    );

  return (
    <>
      <input ref={proxyRef} aria-hidden tabIndex={-1} inputMode="decimal" className="pointer-events-none fixed top-0 left-0 h-px w-px opacity-0" readOnly />
      <QuestionStage
        question={question}
        phase={phase}
        reveal={reveal}
        tolerance={info.tolerance}
        reaction={reaction}
        serverError={error}
        animate={animate}
        inputRef={inputRef}
        onSubmit={submit}
        onType={() => setError(null)}
        onLanded={onLanded}
        status={
          <span>
            <span className="text-ink">רצף {streak}</span>
            <span className="mx-1.5 text-ink-3">·</span>
            <span>שיא {hydrated ? best : 0}</span>
          </span>
        }
        actions={
          <div className="flex gap-2">
            <button
              ref={nextRef}
              type="button"
              onClick={next}
              disabled={!landed}
              className="flex-1 rounded-xl bg-lime px-5 py-3 text-lg font-extrabold text-lime-ink transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
            >
              {alive ? "לשאלה הבאה" : "שחק שוב"}
              <span className="ms-2 text-xs font-medium opacity-60">Enter ↵</span>
            </button>
          </div>
        }
        extra={
          reveal && (
            <>
              {!alive && (
                <div className="anim-rise mt-4 rounded-2xl border border-t-out/40 bg-t-out/10 p-4">
                  <p className="text-lg font-bold">
                    {streak === 0 ? "נפלת כבר בשאלה הראשונה. קורה לטובים ביותר." : `הרצף נגמר אחרי ${streak} ${streak === 1 ? "שאלה" : "שאלות"}.`}
                    {newRecord && <span className="ms-2 text-t-bul">שיא חדש! 🏆</span>}
                  </p>
                  {streak > 0 && (
                    <div className="mt-3">
                      <ShareButtons text={streakShareText({ streak, modeName: info.name, url: origin() + (mode === "free" ? "" : `/play/${mode}`) })} />
                    </div>
                  )}
                </div>
              )}
              {question && (
                <div className="mt-4 flex items-center justify-between gap-3 text-sm text-ink-2">
                  <span>אתגר מישהו עם השאלה הזאת:</span>
                  <div className="w-[180px]">
                    <ShareButtons compact text={questionShareText({ question: question.question, category: question.category, emoji, url })} />
                  </div>
                </div>
              )}
            </>
          )
        }
      />
      {phase !== "revealed" && <p className="mt-4 text-center text-sm text-ink-3">{info.blurb}</p>}
    </>
  );
}
