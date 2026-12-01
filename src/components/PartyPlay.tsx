"use client";

import { useEffect, useRef, useState } from "react";
import { directionText } from "@/lib/copy";
import { formatHuman } from "@/lib/format";
import { parseGuess } from "@/lib/parse";
import { assess, TIER_EMOJI, type Assessment } from "@/lib/scoring";
import { CATEGORIES, type PublicQuestion, type Reveal } from "@/lib/types";
import { landEffects } from "./FreePlay";
import { celebrate } from "./celebrate";
import { api, ApiError } from "./client-api";
import { GuessInput, type GuessInputHandle } from "./GuessInput";
import { LogBar, TIER_VAR } from "./LogBar";
import { getStore, setStore } from "./store";
import { sfx } from "./sound";

const ROUNDS = 5;
type Player = { name: string; total: number };
type Stage = "setup" | "handoff" | "guess" | "loading" | "reveal" | "final";

/** Local pass-and-play: everyone guesses the same question on one device, then a shared reveal. */
export function PartyPlay() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [draft, setDraft] = useState("");
  const [stage, setStage] = useState<Stage>("setup");
  const [round, setRound] = useState(0);
  const [turn, setTurn] = useState(0);
  const [question, setQuestion] = useState<PublicQuestion | null>(null);
  const [guesses, setGuesses] = useState<{ raw: string; value: number }[]>([]);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [results, setResults] = useState<Assessment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [landed, setLanded] = useState(false);
  const seen = useRef<string[]>([]);
  const inputRef = useRef<GuessInputHandle>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (stage === "handoff" || (stage === "reveal" && landed) || stage === "final") btnRef.current?.focus();
  }, [stage, landed, turn]);

  const addPlayer = () => {
    const n = draft.trim().slice(0, 12);
    if (!n || players.length >= 8 || players.some((p) => p.name === n)) return;
    setPlayers([...players, { name: n, total: 0 }]);
    setDraft("");
  };

  const loadQuestion = async () => {
    setStage("loading");
    try {
      const prior = getStore().seen.party ?? [];
      const { question: q } = await api.next({ mode: "free", seen: [...prior, ...seen.current], streak: 2 + round * 2, last: question?.category });
      seen.current.push(q.id);
      setStore((s) => ({ ...s, seen: { ...s.seen, party: [...(s.seen.party ?? []), q.id].slice(-3000) } }));
      setQuestion(q);
      setGuesses([]);
      setReveal(null);
      setTurn(0);
      setStage("handoff");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "משהו השתבש");
      setStage("setup");
    }
  };

  const onGuess = async (raw: string) => {
    const p = parseGuess(raw);
    if (!p.ok || !question) return;
    sfx.submit();
    const all = [...guesses, { raw, value: p.value }];
    setGuesses(all);
    if (turn + 1 < players.length) {
      setTurn(turn + 1);
      setStage("handoff");
      return;
    }
    setStage("loading");
    try {
      const { reveal: r } = await api.reveal({ id: question.id, guess: all[0].raw });
      const res = all.map((g) => assess(g.value, r.answer));
      setReveal(r);
      setResults(res);
      setPlayers(players.map((pl, i) => ({ ...pl, total: pl.total + res[i].score })));
      setLanded(false);
      setStage("reveal");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "משהו השתבש");
      setStage("guess");
    }
  };

  const nextRound = () => {
    sfx.next();
    if (round + 1 >= ROUNDS) {
      setStage("final");
      sfx.challengeComplete("win");
      void celebrate("direct");
      return;
    }
    setRound(round + 1);
    void loadQuestion();
  };

  const card = "rounded-[28px] border border-line bg-card p-6 shadow-[var(--shadow)] sm:p-8";
  const primary = "w-full rounded-xl bg-lime px-5 py-3 text-lg font-extrabold text-lime-ink disabled:opacity-50";

  if (stage === "setup")
    return (
      <section className={card}>
        <p className="text-5xl" aria-hidden>
          🎉
        </p>
        <h1 className="mt-3 text-3xl font-black tracking-tight">זרוק במסיבה</h1>
        <p className="mt-2 text-ink-2">כמה שחקנים, טלפון אחד, {ROUNDS} סיבובים. כל אחד זורק בסתר, ואז חושפים ביחד. הכי קרוב לוקח עד 100 נקודות לסיבוב.</p>
        <form
          className="mt-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) addPlayer();
            else if (players.length >= 2) void loadQuestion();
          }}
        >
          <label htmlFor="pname" className="sr-only">
            שם שחקן
          </label>
          <input
            id="pname"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            maxLength={12}
            placeholder={players.length < 2 ? `שם שחקן ${players.length + 1}` : "עוד שחקן? (או Enter להתחיל)"}
            className="min-w-0 flex-1 rounded-xl border-2 border-line bg-card-2 px-4 py-3 text-lg outline-none focus:border-lime"
          />
          <button type="button" onClick={addPlayer} className="rounded-xl border border-line px-4 font-bold hover:border-ink-3">
            הוסף
          </button>
        </form>
        <ul className="mt-4 flex flex-wrap gap-2">
          {players.map((p) => (
            <li key={p.name} className="flex items-center gap-2 rounded-full bg-card-2 px-3 py-1.5 text-sm font-medium">
              {p.name}
              <button type="button" aria-label={`הסר את ${p.name}`} className="text-ink-3 hover:text-t-out" onClick={() => setPlayers(players.filter((x) => x !== p))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
        {error && <p className="mt-3 text-t-out">{error}</p>}
        <button type="button" className={`${primary} mt-6`} disabled={players.length < 2} onClick={() => void loadQuestion()}>
          {players.length < 2 ? "צריך לפחות 2 שחקנים" : `יאללה, ${players.length} שחקנים`}
        </button>
      </section>
    );

  if (stage === "loading" || !question) return <div className={`${card} h-72 animate-pulse`} aria-busy="true" />;

  const header = (
    <div className="flex items-center justify-between text-sm text-ink-2">
      <span>
        {CATEGORIES[question.category].emoji} {CATEGORIES[question.category].name}
      </span>
      <span className="num">
        סיבוב {round + 1}/{ROUNDS}
      </span>
    </div>
  );

  if (stage === "handoff")
    return (
      <section className={`${card} text-center`}>
        {header}
        <p className="mt-8 text-ink-2">מעבירים את הטלפון ל…</p>
        <p className="mt-2 text-5xl font-black tracking-tight">{players[turn].name}</p>
        <p className="mt-3 text-sm text-ink-3">בלי להציץ בניחושים של אחרים 🙈</p>
        <button ref={btnRef} type="button" className={`${primary} mt-8`} onClick={() => setStage("guess")}>
          אני {players[turn].name}, מוכן <span className="ms-2 text-xs font-medium opacity-60">Enter ↵</span>
        </button>
      </section>
    );

  if (stage === "guess")
    return (
      <section className={card}>
        {header}
        <p className="mt-4 text-sm font-bold text-lime">התור של {players[turn].name}</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">{question.question}</h1>
        <div className="mt-6">
          <GuessInput key={question.id + turn} ref={inputRef} unit={question.unit} busy={false} serverError={error} onSubmit={onGuess} onType={() => setError(null)} />
        </div>
      </section>
    );

  if (stage === "reveal" && reveal) {
    const order = players.map((p, i) => ({ p, a: results[i], g: guesses[i] })).sort((x, y) => x.a.factor - y.a.factor);
    return (
      <section className={card}>
        {header}
        <h1 className="mt-4 text-xl font-bold leading-tight sm:text-2xl">{question.question}</h1>
        <div className="mt-4 rounded-2xl bg-ink px-4 py-3 text-bg">
          <div className="text-xs opacity-70">התשובה</div>
          <div className="num text-3xl font-extrabold">
            {formatHuman(reveal.answer)} <span className="text-base font-medium">{reveal.unit}</span>
          </div>
        </div>
        <div className="mt-4">
          <LogBar
            markers={players.map((p, i) => ({ key: p.name, log10: results[i].log10Ratio, tier: results[i].tier, label: p.name, primary: false }))}
            onLanded={() => {
              setLanded(true);
              landEffects(order[0].a.tier, true, order[0].a.factor);
            }}
            ariaLabel={order.map((o) => `${o.p.name}: ${directionText(o.a)}`).join(". ")}
          />
        </div>
        <ol className={`mt-4 space-y-2 transition-opacity ${landed ? "opacity-100" : "opacity-0"}`}>
          {order.map((o, i) => (
            <li key={o.p.name} className="flex items-center justify-between gap-2 rounded-xl bg-card-2 px-3 py-2">
              <span className="font-bold">
                {i === 0 ? "👑 " : ""}
                {o.p.name}
                <span className="num ms-2 text-sm font-normal text-ink-2">
                  {formatHuman(o.g.value)} · {directionText(o.a)}
                </span>
              </span>
              <span className="num font-black" style={{ color: TIER_VAR[o.a.tier] }}>
                {TIER_EMOJI[o.a.tier]} +{o.a.score}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-ink">{reveal.explanation}</p>
        <button ref={btnRef} type="button" disabled={!landed} className={`${primary} mt-5`} onClick={nextRound}>
          {round + 1 >= ROUNDS ? "לתוצאות" : "לסיבוב הבא"} <span className="ms-2 text-xs font-medium opacity-60">Enter ↵</span>
        </button>
      </section>
    );
  }

  const ranking = [...players].sort((a, b) => b.total - a.total);
  return (
    <section className={`${card} text-center`}>
      <p className="text-5xl" aria-hidden>
        🏆
      </p>
      <h1 className="mt-2 text-3xl font-black">{ranking[0].name} לוקח את הערב!</h1>
      <ol className="mt-6 space-y-2 text-start">
        {ranking.map((p, i) => (
          <li key={p.name} className="flex items-center justify-between rounded-xl bg-card-2 px-4 py-3">
            <span className="font-bold">
              <span className="num me-2 text-ink-3">{i + 1}.</span>
              {p.name}
            </span>
            <span className="num text-xl font-black">{p.total}</span>
          </li>
        ))}
      </ol>
      <button
        ref={btnRef}
        type="button"
        className={`${primary} mt-6`}
        onClick={() => {
          setPlayers(players.map((p) => ({ ...p, total: 0 })));
          setRound(0);
          void loadQuestion();
        }}
      >
        עוד סיבוב, אותם שחקנים <span className="ms-2 text-xs font-medium opacity-60">Enter ↵</span>
      </button>
    </section>
  );
}
