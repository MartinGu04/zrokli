"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { formatFull, formatHuman } from "@/lib/format";
import { parseGuess } from "@/lib/parse";
import { sfx } from "./sound";

const CHIPS: { label: string; word: string }[] = [
  { label: "אלף", word: "אלף" },
  { label: "מיליון", word: "מיליון" },
  { label: "מיליארד", word: "מיליארד" },
];
const MAG_TAIL = /\s*(אלף|מיליון|מיליארד|טריליון|k|m|b|bn)\s*$/i;

export interface GuessInputHandle {
  focus: () => void;
}

export const GuessInput = forwardRef<
  GuessInputHandle,
  {
    unit: string;
    busy: boolean;
    serverError?: string | null;
    onSubmit: (raw: string) => void;
    onType?: () => void;
  }
>(function GuessInput({ unit, busy, serverError, onSubmit, onType }, ref) {
  const [raw, setRaw] = useState("");
  const [showError, setShowError] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus({ preventScroll: true }) }));

  const parsed = useMemo(() => parseGuess(raw), [raw]);
  const preview = useMemo(() => {
    if (!parsed.ok) return null;
    const v = parsed.value;
    const full = formatFull(v);
    const human = formatHuman(v);
    const typedPlain = raw.replace(/,/g, "").trim();
    const parts: string[] = [];
    if (full !== typedPlain) parts.push(full);
    if (v >= 1e6 && human !== full) parts.push(human);
    return parts.length ? parts.join(" · ") : null;
  }, [parsed, raw]);

  const submit = () => {
    if (busy) return;
    if (!parsed.ok) {
      sfx.invalid();
      setShowError(true);
      setShakeKey((k) => k + 1);
      inputRef.current?.focus();
      return;
    }
    onSubmit(raw);
  };

  const applyChip = (word: string) => {
    sfx.chip();
    const base = raw.replace(MAG_TAIL, "").trim();
    setRaw(base ? `${base} ${word}` : word);
    setShowError(false);
    inputRef.current?.focus();
  };

  const error = serverError ?? (showError && !parsed.ok ? parsed.error : null);

  return (
    <form
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
    >
      <div key={shakeKey} className={shakeKey ? "anim-shake" : undefined}>
        <label htmlFor="guess" className="sr-only">
          הניחוש שלך{unit ? ` (${unit})` : ""}
        </label>
        <div
          className={`flex items-center gap-3 rounded-2xl border-2 bg-card px-4 py-2 transition-colors focus-within:border-lime ${
            error ? "border-t-out" : "border-line"
          }`}
        >
          <input
            ref={inputRef}
            id="guess"
            name="guess"
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setShowError(false);
              onType?.();
            }}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="decimal"
            enterKeyHint="go"
            dir="rtl"
            placeholder="?"
            aria-invalid={!!error}
            aria-describedby="guess-help"
            disabled={busy}
            className="num min-w-0 flex-1 bg-transparent py-2 text-center text-4xl font-bold tracking-tight text-ink outline-none placeholder:text-ink-3 disabled:opacity-60 sm:text-5xl"
          />
          {unit && <span className="max-w-[40%] shrink-0 text-base font-medium leading-tight text-ink-2 sm:text-lg">{unit}</span>}
        </div>
      </div>
      <div id="guess-help" aria-live="polite" className="num mt-2 min-h-6 text-center text-sm">
        {error ? <span className="text-t-out">{error}</span> : preview ? <span className="text-ink-2">= {preview}</span> : <span className="text-ink-3">אפשר גם 2.5 מיליון, <bdi dir="ltr">12k</bdi> או <bdi dir="ltr">3×10^6</bdi></span>}
      </div>
      <div className="mt-3 flex items-stretch gap-2">
        {CHIPS.map((c) => (
          <button
            key={c.word}
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => applyChip(c.word)}
            className="flex-1 rounded-xl border border-line bg-card-2 px-2 py-2.5 text-sm font-medium text-ink-2 transition hover:border-ink-3 hover:text-ink active:scale-95"
          >
            {c.label}
          </button>
        ))}
        <button
          type="submit"
          disabled={busy}
          className="flex-[1.6] rounded-xl bg-lime px-4 py-2.5 text-lg font-extrabold text-lime-ink shadow-[0_8px_30px_-10px_var(--lime)] transition hover:brightness-105 active:scale-[0.97] disabled:opacity-60"
        >
          {busy ? "זורק…" : "זרוק!"}
          <span className="ms-2 hidden text-xs font-medium opacity-60 sm:inline">Enter ↵</span>
        </button>
      </div>
    </form>
  );
});
