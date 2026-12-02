"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Enter advances when `enabled`, wherever focus is (except inside other controls).
 * Key-repeat is ignored so holding Enter can't skip a reveal.
 */
export function useEnterToAdvance(enabled: boolean, onEnter: () => void, buttonRef: RefObject<HTMLElement | null>) {
  const cb = useRef(onEnter);
  cb.current = onEnter;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.isComposing || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t === buttonRef.current) return; // native button click handles it
      if (t && t.closest("input, textarea, select, button, a, summary")) return;
      e.preventDefault();
      cb.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, buttonRef]);
}
