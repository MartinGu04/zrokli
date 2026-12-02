"use client";

import { useEffect, useRef, useState } from "react";

type Toast = { id: number; text: string; emoji?: string };
let seq = 0;
const listeners = new Set<(t: Toast) => void>();

export function toast(text: string, emoji?: string) {
  const t = { id: ++seq, text, emoji };
  listeners.forEach((l) => l(t));
}

const SHOW_MS = 2600;

/**
 * One toast at a time, shown in the logo's slot of the header (rendered inside it by Shell).
 * It sits in normal page layout, not over it: it can never cover the question, the answer
 * cards, the accuracy bar, the input, the next button or the header controls, and it causes
 * no layout shift. Further toasts wait in a short queue.
 */
export function Toasts() {
  const [current, setCurrent] = useState<Toast | null>(null);
  const queue = useRef<Toast[]>([]);
  const busy = useRef(false);

  useEffect(() => {
    const showNext = () => {
      const t = queue.current.shift();
      if (!t) {
        busy.current = false;
        setCurrent(null);
        return;
      }
      busy.current = true;
      setCurrent(t);
      setTimeout(showNext, SHOW_MS);
    };
    const l = (t: Toast) => {
      queue.current = [...queue.current, t].slice(-4);
      if (!busy.current) showNext();
    };
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);

  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-0 flex items-center">
      {current && (
        <div
          key={current.id}
          data-toast
          className="anim-toast flex max-h-full min-w-0 items-center gap-1.5 rounded-2xl border border-line bg-card px-3 py-1.5 text-[13px] leading-tight font-semibold text-ink shadow-[var(--shadow)]"
        >
          {current.emoji && <span className="shrink-0 text-base">{current.emoji}</span>}
          <span className="line-clamp-2">{current.text}</span>
        </div>
      )}
    </div>
  );
}
