"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { directionText } from "@/lib/copy";
import { MathText } from "./MathText";
import { formatHuman } from "@/lib/format";
import { survives, verdictFor, type Tier } from "@/lib/scoring";
import type { Reveal } from "@/lib/types";
import { LogBar, TIER_VAR } from "./LogBar";

function useRolling(target: number, run: boolean, duration = 650) {
  const [v, setV] = useState(run ? target / 1000 : target);
  useEffect(() => {
    if (!run || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      return;
    }
    let raf = 0;
    let start = 0;
    const from = Math.log10(target) - 3;
    const to = Math.log10(target);
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - t, 4);
      setV(t >= 1 ? target : Math.pow(10, from + (to - from) * e));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, run, duration]);
  return v;
}

function NumberCard({ label, value, unit, accent, children }: { label: string; value: string; unit: string; accent?: boolean; children?: ReactNode }) {
  return (
    <div className={`min-w-0 flex-1 rounded-2xl px-4 py-3 ${accent ? "bg-ink text-bg" : "bg-card-2"}`}>
      <div className={`text-xs font-medium ${accent ? "opacity-70" : "text-ink-2"}`}>{label}</div>
      <div className="num mt-0.5 truncate text-2xl font-extrabold tracking-tight sm:text-3xl">
        {value}
      </div>
      <div className={`truncate text-xs ${accent ? "opacity-70" : "text-ink-3"}`}>{unit}</div>
      {children}
    </div>
  );
}

export function RevealPanel({
  reveal,
  tolerance = 10,
  animate = true,
  reaction,
  onLanded,
  actions,
  extra,
}: {
  reveal: Reveal;
  tolerance?: number;
  animate?: boolean;
  reaction: string;
  onLanded?: () => void;
  actions: ReactNode;
  extra?: ReactNode;
}) {
  const a = reveal.assessment;
  const alive = survives(a.factor, tolerance);
  const tier: Tier = alive ? a.tier : "out";
  const [landed, setLanded] = useState(!animate);
  const rolled = useRolling(reveal.answer, animate);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const verdict = verdictFor(a.tier, alive);
  const dirText = directionText(a);

  return (
    <section aria-label="תוצאה" className="w-full">
      <div className="flex gap-3">
        <NumberCard label="הניחוש שלך" value={formatHuman(reveal.guess)} unit={reveal.unit} />
        <NumberCard label="התשובה" value={formatHuman(rolled)} unit={reveal.unit} accent />
      </div>

      <div className="mt-5 min-h-[92px]" aria-live="polite">
        <div className={landed ? "anim-pop" : "opacity-0"}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-4xl font-black tracking-tight sm:text-5xl" style={{ color: TIER_VAR[tier] }}>
              {verdict}
            </h2>
            <span className="num text-xl font-bold text-ink sm:text-2xl">{dirText}</span>
          </div>
          {reaction && <p className="mt-1.5 text-base text-ink-2">{reaction}</p>}
        </div>
      </div>

      <div className="mt-3">
        <LogBar
          markers={[{ key: "you", log10: a.log10Ratio, tier, label: "אתה", primary: true }]}
          tolerance={tolerance}
          animate={animate}
          onLanded={() => {
            setLanded(true);
            onLanded?.();
          }}
          ariaLabel={`הניחוש שלך: ${formatHuman(reveal.guess)}. התשובה: ${formatHuman(reveal.answer)}. ${dirText}. ${verdict}`}
        />
      </div>

      <div className={`transition-opacity duration-300 ${landed ? "opacity-100" : "opacity-0"}`}>
        <div className="mt-4">{actions}</div>
        {extra}
        <p className="mt-5 text-[17px] leading-relaxed text-ink">{reveal.explanation}</p>

        <details ref={detailsRef} className="group mt-4 rounded-2xl border border-line bg-card/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-bold text-ink-2 hover:text-ink">
            <span>איך הגענו למספר הזה?</span>
            <span className="transition-transform group-open:rotate-180" aria-hidden>
              ▾
            </span>
          </summary>
          <div className="space-y-4 px-4 pb-4 text-sm leading-relaxed text-ink-2">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-card-2 px-2.5 py-1 font-medium text-ink">
                {reveal.kind === "fact" ? "📌 נתון מתועד" : "🧮 הערכה מחושבת"}
              </span>
              {reveal.year && <span className="rounded-full bg-card-2 px-2.5 py-1">נכון ל-{reveal.year}</span>}
              <span className="num rounded-full bg-card-2 px-2.5 py-1">
                {formatHuman(reveal.answer, 4)} {reveal.unit}
              </span>
            </div>
            {reveal.calculation?.length ? (
              <div>
                <h3 className="mb-1 font-bold text-ink">החישוב</h3>
                <ol className="list-decimal space-y-1 ps-5">
                  {reveal.calculation.map((c, i) => (
                    <li key={i} className="num">
                      <MathText text={c} />
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {reveal.assumptions?.length ? (
              <div>
                <h3 className="mb-1 font-bold text-ink">הנחות</h3>
                <ul className="list-disc space-y-1 ps-5">
                  {reveal.assumptions.map((c, i) => (
                    <li key={i}>
                      <MathText text={c} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div>
              <h3 className="mb-1 font-bold text-ink">מקורות</h3>
              <ul className="space-y-1">
                {reveal.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-words underline decoration-ink-3 underline-offset-2 hover:text-ink" dir="auto">
                      {s.title} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
