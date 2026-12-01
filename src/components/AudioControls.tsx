"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconMusic, IconSoundOff, IconSoundOn } from "./icons";
import { audioUnlocked, setAudio, sfx, unlockAudio } from "./sound";
import { setStore, useHydrated, useStore } from "./store";
import { toast } from "./Toasts";

/**
 * Header audio control: one button (mute/unmute at a glance) plus a small panel with
 * separate volume sliders for sound effects and music. Preferences persist locally.
 */
export function AudioControls() {
  const store = useStore();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  const { fxVolume, musicVolume, muted } = store.settings;
  const silent = muted || (fxVolume === 0 && musicVolume === 0);

  // keep the engine in sync with stored preferences
  useEffect(() => {
    if (hydrated) setAudio({ fx: fxVolume, music: musicVolume, muted });
  }, [hydrated, fxVolume, musicVolume, muted]);

  // first time audio actually starts, say once where the controls are
  useEffect(() => {
    if (!hydrated || store.settings.audioHintShown || silent) return;
    const onGesture = () => {
      setTimeout(() => {
        if (!audioUnlocked()) return;
        toast("יש מוזיקה ואפקטים 🎵 אפשר לכוון או להשתיק למעלה", "🔊");
        setStore((s) => ({ ...s, settings: { ...s.settings, audioHintShown: true } }));
      }, 600);
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [hydrated, store.settings.audioHintShown, silent]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const update = (patch: Partial<{ fxVolume: number; musicVolume: number; muted: boolean }>) => {
    const next = { fxVolume, musicVolume, muted, ...patch };
    setStore((s) => ({ ...s, settings: { ...s.settings, ...next, audioHintShown: true } }));
    setAudio({ fx: next.fxVolume, music: next.musicVolume, muted: next.muted });
    unlockAudio(); // inside the user's gesture
  };

  const row = "flex items-center gap-3";
  const slider =
    "h-2 w-full cursor-pointer appearance-none rounded-full bg-card-2 accent-[var(--lime)] [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-lime [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-lime";

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="rounded-full p-2 hover:bg-card hover:text-ink"
        aria-label="צלילים ומוזיקה"
        aria-expanded={open}
        aria-controls={id}
        title="צלילים ומוזיקה"
      >
        {hydrated && !silent ? <IconSoundOn /> : <IconSoundOff />}
      </button>
      {open && (
        <div id={id} role="dialog" aria-label="הגדרות שמע" className="anim-rise absolute top-11 left-0 z-40 w-64 rounded-2xl border border-line bg-card p-4 text-ink shadow-[var(--shadow)]">
          <div className={row}>
            <span aria-hidden className="w-6 text-center text-ink-2">
              <IconSoundOn className="inline" />
            </span>
            <label className="flex-1 text-sm">
              <span className="mb-1 flex justify-between text-ink-2">
                <span>אפקטים</span>
                <span className="num">{Math.round(fxVolume * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(fxVolume * 100)}
                onChange={(e) => update({ fxVolume: Number(e.target.value) / 100, muted: false })}
                onPointerUp={() => sfx.toggleOn()}
                onKeyUp={() => sfx.toggleOn()}
                className={slider}
                dir="ltr"
                aria-label="עוצמת אפקטים"
              />
            </label>
          </div>
          <div className={`${row} mt-4`}>
            <span aria-hidden className="w-6 text-center text-ink-2">
              <IconMusic className="inline" />
            </span>
            <label className="flex-1 text-sm">
              <span className="mb-1 flex justify-between text-ink-2">
                <span>מוזיקה</span>
                <span className="num">{Math.round(musicVolume * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => update({ musicVolume: Number(e.target.value) / 100, muted: false })}
                className={slider}
                dir="ltr"
                aria-label="עוצמת מוזיקה"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => {
              update({ muted: !muted });
              if (muted) setTimeout(() => sfx.toggleOn(), 50);
            }}
            className={`mt-4 w-full rounded-xl px-3 py-2 text-sm font-bold ${muted ? "bg-lime text-lime-ink" : "border border-line text-ink hover:border-ink-3"}`}
            aria-pressed={muted}
          >
            {muted ? "להפעיל צלילים" : "השתק הכול"}
          </button>
        </div>
      )}
    </div>
  );
}
