"use client";

import type { ReactNode, Ref } from "react";
import { CATEGORIES, type PublicQuestion, type Reveal } from "@/lib/types";
import { GuessInput, type GuessInputHandle } from "./GuessInput";
import { RevealPanel } from "./RevealPanel";

export type Phase = "loading" | "asking" | "submitting" | "revealed";

function Dots({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-1" role="img" aria-label={`רמת קושי ${n} מתוך 3`} title={["", "קל", "בינוני", "קשה"][n]}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={`h-1.5 w-4 rounded-full ${i <= n ? "bg-ink-2" : "bg-line"}`} />
      ))}
    </span>
  );
}

export function QuestionStage(props: {
  question: PublicQuestion | null;
  status?: ReactNode;
  phase: Phase;
  reveal: Reveal | null;
  tolerance?: number;
  reaction?: string;
  serverError?: string | null;
  animate?: boolean;
  inputRef?: Ref<GuessInputHandle>;
  onSubmit: (raw: string) => void;
  onType?: () => void;
  onLanded?: () => void;
  actions?: ReactNode;
  extra?: ReactNode;
}) {
  const { question: q, phase, reveal } = props;
  const showReveal = phase === "revealed" && reveal;
  return (
    <article className="relative rounded-[28px] border border-line bg-card p-5 shadow-[var(--shadow)] sm:p-7">
      <div className="flex items-center justify-between gap-3 text-sm text-ink-2">
        {q ? (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span aria-hidden>{CATEGORIES[q.category].emoji}</span>
            {CATEGORIES[q.category].name}
            <span className="ms-2">
              <Dots n={q.difficulty} />
            </span>
          </span>
        ) : (
          <span className="h-4 w-24 animate-pulse rounded bg-card-2" />
        )}
        <span className="num font-medium">{props.status}</span>
      </div>

      {q ? (
        <h1
          key={q.id}
          className={`anim-rise mt-4 font-bold leading-[1.2] tracking-tight text-balance text-ink ${
            showReveal ? "text-xl sm:text-2xl" : "text-[28px] sm:text-[38px]"
          }`}
        >
          {q.question}
        </h1>
      ) : (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="טוען שאלה">
          <div className="h-8 w-11/12 animate-pulse rounded-lg bg-card-2" />
          <div className="h-8 w-2/3 animate-pulse rounded-lg bg-card-2" />
        </div>
      )}

      <div className="mt-6">
        {showReveal ? (
          <RevealPanel
            key={reveal.id + reveal.guess}
            reveal={reveal}
            tolerance={props.tolerance}
            animate={props.animate}
            reaction={props.reaction ?? ""}
            onLanded={props.onLanded}
            actions={props.actions}
            extra={props.extra}
          />
        ) : q ? (
          <GuessInput key={q.id} ref={props.inputRef} unit={q.unit} busy={phase === "submitting"} serverError={props.serverError} onSubmit={props.onSubmit} onType={props.onType} />
        ) : (
          <div className="h-[140px]" />
        )}
      </div>
    </article>
  );
}
