"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; text: string; emoji?: string };
let seq = 0;
const listeners = new Set<(t: Toast) => void>();

export function toast(text: string, emoji?: string) {
  const t = { id: ++seq, text, emoji };
  listeners.forEach((l) => l(t));
}

export function Toasts() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const l = (t: Toast) => {
      setItems((xs) => [...xs, t]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== t.id)), 3600);
    };
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex flex-col-reverse items-center gap-2 px-4">
      {items.map((t) => (
        <div key={t.id} className="anim-toast flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm font-medium text-ink shadow-[var(--shadow)]">
          {t.emoji && <span className="text-lg">{t.emoji}</span>}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
