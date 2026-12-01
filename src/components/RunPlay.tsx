"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { recordAnswer, recordChallenge, recordDaily, type Achievement } from "@/lib/achievements";
import { pickReaction } from "@/lib/copy";
import { formatCountdown, jerusalemDateKey, msUntilNextDaily } from "@/lib/daily";
import { formatHuman } from "@/lib/format";
import { TIER_EMOJI } from "@/lib/scoring";
import { challengeShareText, dailyShareText, pad3 } from "@/lib/shareText";
import type { RunState } from "@/lib/storage";
import { api, ApiError } from "./client-api";
import { announceUnlocks, landEffects } from "./FreePlay";
import { celebrate } from "./celebrate";
import type { GuessInputHandle } from "./GuessInput";
import { TIER_VAR } from "./LogBar";
import { QuestionStage, type Phase } from "./QuestionStage";
import { origin } from "./share";
import { ShareButtons } from "./ShareButtons";
import { sfx } from "./sound";
import { getStore, setStore, useHydrated } from "./store";
import { useEnterToAdvance } from "./useEnter";

export interface Opponent {
  token: string;
  name?: string;
  score: number;
  emoji: string;
  scores: number[];
}

const runKey = (kind: "daily" | "challenge", id: string) => `${kind}:${id}`;

export function RunPlay({ kind, set, opponent }: { kind: "daily" | "challenge"; set?: string; opponent?: Opponent }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const [run, setRun] = useState<RunState | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [landed, setLanded] = useState(false);
  const [animate, setAnimate] = useState(true);
  const [reaction, setReaction] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [freshSummary, setFreshSummary] = useState(false);
  const inputRef = useRef<GuessInputHandle>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const proxyRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  const save = (r: RunState) => {
    setRun(r);
    setStore((st) => ({ ...st, runs: { ...st.runs, [runKey(r.kind, r.kind === "daily" ? r.date! : r.set)]: r } }));
  };

  useEffect(() => {
    if (!hydrated || started.current) return;
    started.current = true;
    const existing = getStore().runs[runKey(kind, kind === "daily" ? jerusalemDateKey() : (set ?? ""))];
    if (existing) {
      const r = opponent && !existing.opponent ? { ...existing, opponent: opponent.token } : existing;
      setRun(r);
      if (r !== existing) save(r);
      if (r.reveals.length >= r.questions.length) setShowSummary(true);
      setPhase("asking");
      return;
    }
    api
      .startRun({ kind, set })
      .then((res) => {
        const r: RunState = {
          kind,
          token: res.token,
          set: res.set,
          date: res.date,
          number: res.number,
          questions: res.questions,
          reveals: [],
          opponent: opponent?.token,
          startedAt: Date.now(),
        };
        save(r);
        setPhase("asking");
        if (kind === "challenge" && !set) router.replace(`/c/${res.set}`, { scroll: false });
      })
      .catch((e) => setFatal(e instanceof ApiError ? e.message : "משהו השתבש"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const index = run ? (phase === "revealed" ? run.reveals.length - 1 : run.reveals.length) : 0;
  const question = run?.questions[index] ?? null;
  const reveal = phase === "revealed" && run ? run.reveals[run.reveals.length - 1] : null;

  const submit = async (raw: string) => {
    if (!run || phase !== "asking" || run.reveals.length >= run.questions.length) return;
    setPhase("submitting");
    setError(null);
    sfx.submit();
    try {
      const res = await api.answerRun({ token: run.token, guess: raw, name: getStore().settings.name });
      const q = run.questions[res.index];
      const next: RunState = {
        ...run,
        token: res.token,
        reveals: [...run.reveals, res.reveal],
        result: res.result ? { token: res.result.token, score: res.result.payload.sc, emoji: res.result.payload.e, scores: res.result.payload.p } : run.result,
      };
      let unlocked: Achievement[] = [];
      setStore((st) => {
        let s = recordAnswer(st, { category: q.category, assessment: res.reveal.assessment, alive: true, mode: kind, streak: 0, hour: new Date().getHours() });
        unlocked = s.unlocked;
        if (res.done && next.result) {
          const fin = kind === "daily" ? recordDaily(s.store, next.date!, next.result.score) : recordChallenge(s.store);
          unlocked = [...unlocked, ...fin.unlocked];
          s = fin;
        }
        return { ...s.store, runs: { ...s.store.runs, [runKey(kind, kind === "daily" ? next.date! : next.set)]: next } };
      });
      setRun(next);
      setReaction((prev) => pickReaction(res.reveal.assessment, true, Math.random, prev));
      setLanded(false);
      setAnimate(true);
      setPhase("revealed");
      announceUnlocks(unlocked);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "משהו השתבש");
      setPhase("asking");
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const onLanded = () => {
    setLanded(true);
    if (reveal) landEffects(reveal.assessment.tier, true, reveal.assessment.factor);
    setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 30);
  };

  const next = () => {
    if (!run || phase !== "revealed" || !landed) return;
    if (run.reveals.length >= run.questions.length) {
      setFreshSummary(true);
      setShowSummary(true);
      setPhase("asking");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    proxyRef.current?.focus({ preventScroll: true });
    sfx.next();
    setPhase("asking");
    setLanded(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEnterToAdvance(phase === "revealed" && landed, () => void next(), nextRef);

  if (fatal)
    return (
      <div className="rounded-3xl border border-line bg-card p-6 text-center">
        <p className="text-lg font-bold">{fatal}</p>
        <Link href="/" className="mt-4 inline-block rounded-xl bg-lime px-5 py-2.5 font-bold text-lime-ink">
          לזרוק חופשי
        </Link>
      </div>
    );

  if (run && showSummary && run.result) return <RunSummary run={run} opponent={opponent} fresh={freshSummary} />;

  const total = run?.questions.length ?? 5;
  return (
    <>
      <input ref={proxyRef} aria-hidden tabIndex={-1} inputMode="decimal" className="pointer-events-none fixed top-0 left-0 h-px w-px opacity-0" readOnly />
      {opponent && !run?.reveals.length && phase !== "revealed" && (
        <div className="mb-4 rounded-2xl border border-lime/40 bg-lime-soft px-4 py-3 text-sm">
          <b>{opponent.name ?? "מישהו"}</b> עשה <b className="num">{opponent.score}/500</b> על אותן 5 שאלות. תעקוף?
        </div>
      )}
      <Progress run={run} current={index} phase={phase} />
      <QuestionStage
        question={question}
        phase={run ? phase : "loading"}
        reveal={reveal}
        reaction={reaction}
        serverError={error}
        animate={animate}
        inputRef={inputRef}
        onSubmit={submit}
        onType={() => setError(null)}
        onLanded={onLanded}
        status={
          <span>
            {kind === "daily" && run?.number ? `#${pad3(run.number)} · ` : ""}
            שאלה {Math.min(index + 1, total)}/{total}
          </span>
        }
        actions={
          reveal && (
            <div className="flex items-center gap-3">
              <button
                ref={nextRef}
                type="button"
                onClick={next}
                disabled={!landed}
                className="flex-1 rounded-xl bg-lime px-5 py-3 text-lg font-extrabold text-lime-ink transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
              >
                {run && run.reveals.length >= run.questions.length ? "לתוצאה הסופית" : "לשאלה הבאה"}
                <span className="ms-2 text-xs font-medium opacity-60">Enter ↵</span>
              </button>
              <div className="num w-20 text-center">
                <div className="text-2xl font-black" style={{ color: TIER_VAR[reveal.assessment.tier] }}>
                  +{reveal.assessment.score}
                </div>
                <div className="text-xs text-ink-3">נקודות</div>
              </div>
            </div>
          )
        }
      />
    </>
  );
}

function Progress({ run, current, phase }: { run: RunState | null; current: number; phase: Phase }) {
  const n = run?.questions.length ?? 5;
  return (
    <ol className="mb-3 flex gap-1.5" aria-label="התקדמות">
      {Array.from({ length: n }, (_, i) => {
        const r = run?.reveals[i];
        const isCurrent = i === current && phase !== "revealed";
        return (
          <li
            key={i}
            className={`h-2 flex-1 rounded-full transition-colors ${r ? "" : isCurrent ? "bg-ink-2" : "bg-line"}`}
            style={r ? { background: TIER_VAR[r.assessment.tier] } : undefined}
            aria-label={r ? `שאלה ${i + 1}: ${r.assessment.score} נקודות` : `שאלה ${i + 1}`}
          />
        );
      })}
    </ol>
  );
}

function useCountdown() {
  const [ms, setMs] = useState(() => msUntilNextDaily());
  useEffect(() => {
    const t = setInterval(() => setMs(msUntilNextDaily()), 1000);
    return () => clearInterval(t);
  }, []);
  return ms;
}

function Countdown() {
  const ms = useCountdown();
  return <span className="num font-bold text-ink">{formatCountdown(ms)}</span>;
}

/** Score count-up with arcade ticks every 20 points and a callback when it settles. */
function useCountUp(target: number, withSound: boolean, onDone?: () => void) {
  const [v, setV] = useState(withSound ? 0 : target);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!withSound || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      if (withSound) done.current?.();
      return;
    }
    let raf = 0;
    let start = 0;
    let lastStep = 0;
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / 1100);
      const val = Math.round(target * (1 - Math.pow(1 - t, 3)));
      setV(val);
      const k = Math.floor(val / 20);
      if (k > lastStep) {
        lastStep = k;
        sfx.tick(k);
      }
      if (t < 1) raf = requestAnimationFrame(step);
      else done.current?.();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, withSound]);
  return v;
}

function verdictForScore(score: number) {
  if (score >= 450) return "מחשבון אנושי. אין מה להוסיף.";
  if (score >= 380) return "וואלה, יש לך את זה.";
  if (score >= 300) return "יפה מאוד! יש פה אינסטינקט.";
  if (score >= 200) return "לא רע בכלל. מחר יהיה טוב יותר.";
  if (score >= 100) return "זרקת מספרים וקיווית לטוב.";
  return "היית בכיוון, רק בכוכב לכת אחר.";
}

export function RunSummary({ run, opponent, fresh = false }: { run: RunState; opponent?: Opponent; fresh?: boolean }) {
  const result = run.result!;
  const isDaily = run.kind === "daily";
  const shown = useCountUp(result.score, fresh, () => {
    if (isDaily) sfx.dailyComplete(result.score);
    else if (!opponent) sfx.challengeComplete("done");
    else sfx.challengeComplete(result.score > opponent.score ? "win" : result.score < opponent.score ? "lose" : "tie");
    if (isDaily && result.score >= 400) void celebrate("bul");
    if (!isDaily && opponent && result.score > opponent.score) void celebrate("direct");
  });
  const shareUrl = isDaily ? `${origin()}/daily` : `${origin()}/c/${run.set}?r=${encodeURIComponent(result.token)}`;
  const text = isDaily
    ? dailyShareText({ number: run.number ?? 1, emoji: result.emoji, score: result.score, url: shareUrl })
    : challengeShareText({ name: getStore().settings.name, score: result.score, emoji: result.emoji, url: shareUrl });
  const diff = opponent ? result.score - opponent.score : 0;

  return (
    <div className="anim-rise space-y-5">
      <section className="rounded-[28px] border border-line bg-card p-6 text-center shadow-[var(--shadow)]">
        <p className="text-sm font-medium text-ink-2">{isDaily ? `הזריקה היומית #${pad3(run.number ?? 1)}` : "זרוק על חבר"}</p>
        <p className="num mt-2 text-7xl font-black tracking-tight text-ink">
          {shown}
          <span className="text-2xl font-bold text-ink-3">/500</span>
        </p>
        <p className="mt-2 text-3xl tracking-[0.2em]" aria-label="תוצאות לפי שאלה">
          {[...result.emoji].join("")}
        </p>
        <p className="mt-3 text-lg font-bold text-ink">{verdictForScore(result.score)}</p>
        {opponent && (
          <div className="mt-5 rounded-2xl bg-card-2 p-4">
            <p className="text-2xl font-black" style={{ color: diff > 0 ? "var(--t-bul)" : diff < 0 ? "var(--t-out)" : "var(--t-alive)" }}>
              {diff > 0 ? "ניצחת! 🏆" : diff < 0 ? "הפסדת. הפעם." : "תיקו מושלם 🤝"}
            </p>
            <p className="num mt-1 text-ink-2">
              אתה {result.score} · {opponent.name ?? "החבר"} {opponent.score}
            </p>
          </div>
        )}
        <div className="mt-5">
          <ShareButtons text={text} />
        </div>
        {!isDaily && <p className="mt-2 text-xs text-ink-3">הלינק כולל את התוצאה שלך (חתומה, בלי תשובות). מי שיפתח אותו יקבל את אותן 5 שאלות.</p>}
        {isDaily && (
          <p className="mt-4 text-sm text-ink-2">
            הזריקה הבאה בעוד <Countdown />
          </p>
        )}
      </section>

      <section aria-label="פירוט" className="space-y-2">
        {run.questions.map((q, i) => {
          const r = run.reveals[i];
          if (!r) return null;
          const opp = opponent?.scores[i];
          return (
            <div key={q.id} className="rounded-2xl border border-line bg-card px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-ink">{q.question}</p>
                <span className="num shrink-0 text-lg font-black" style={{ color: TIER_VAR[r.assessment.tier] }}>
                  {TIER_EMOJI[r.assessment.tier]} {r.assessment.score}
                </span>
              </div>
              <p className="num mt-1 text-xs text-ink-2">
                ניחשת {formatHuman(r.guess)} · התשובה {formatHuman(r.answer)} {r.unit}
                {opp !== undefined && <span className="ms-2 text-ink-3">· {opponent?.name ?? "החבר"}: {opp}</span>}
              </p>
            </div>
          );
        })}
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href="/" className="flex-1 rounded-xl bg-lime px-5 py-3 text-center text-lg font-extrabold text-lime-ink">
          להמשיך לזרוק חופשי
        </Link>
        {isDaily ? (
          <Link href="/friend" className="flex-1 rounded-xl border border-line px-5 py-3 text-center font-bold text-ink hover:border-ink-3">
            לאתגר חבר 🥊
          </Link>
        ) : (
          <Link href="/friend?new=1" className="flex-1 rounded-xl border border-line px-5 py-3 text-center font-bold text-ink hover:border-ink-3">
            אתגר חדש 🥊
          </Link>
        )}
      </div>
    </div>
  );
}
