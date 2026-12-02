"use client";

import type { ReactNode, Ref } from "react";
import type { PublicQuestion, Reveal } from "@/lib/types";
import { GuessInput, type GuessInputHandle } from "./GuessInput";
import { RevealPanel } from "./RevealPanel";

export type Phase = "loading" | "asking" | "submitting" | "revealed";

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
    <article data-no-cover className="relative rounded-[28px] border border-line bg-card p-5 shadow-[var(--shadow)] sm:p-7">
      <div className="num flex min-h-5 items-center justify-between gap-3 text-sm font-medium text-ink-2">{props.status}</div>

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
