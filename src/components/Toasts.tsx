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
 * One toast at a time, over the header strip: it never covers the question,
 * the answer cards or the "next" button. Further toasts wait in a short queue.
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
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-2 z-50 flex justify-center px-4">
      {current && (
        <div key={current.id} className="anim-toast flex max-w-[560px] items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-medium text-ink shadow-[var(--shadow)]">
          {current.emoji && <span className="text-lg">{current.emoji}</span>}
          <span>{current.text}</span>
        </div>
      )}
    </div>
  );
}
