"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { jerusalemDateKey } from "@/lib/daily";
import { IconChart, IconMoon, IconSoundOff, IconSoundOn, IconSun } from "./icons";
import { installAudioUnlock, setSoundEnabled, sfx, unlockAudio } from "./sound";
import { setStore, useHydrated, useStore } from "./store";
import { Toasts } from "./Toasts";
import { Wordmark } from "./Wordmark";

export const NAV = [
  { href: "/", label: "זרוק חופשי", short: "חופשי" },
  { href: "/daily", label: "הזריקה היומית", short: "יומית" },
  { href: "/friend", label: "זרוק על חבר", short: "על חבר" },
  { href: "/play/hardcore", label: "ללא רחמים", short: "ללא רחמים" },
  { href: "/play/absurd", label: "זרוק הזוי", short: "הזוי" },
  { href: "/play/israel", label: "זרוק ישראלי", short: "ישראלי" },
  { href: "/party", label: "זרוק במסיבה", short: "מסיבה" },
];

export function Shell({ children }: { children: ReactNode }) {
  const store = useStore();
  const hydrated = useHydrated();
  const path = usePathname();
  const theme = store.settings.theme === "light" ? "light" : "dark";
  const dailyDone = hydrated && store.stats.daily.last === jerusalemDateKey();

  useEffect(() => {
    if (hydrated) document.documentElement.dataset.theme = theme;
  }, [theme, hydrated]);

  // Audio: preference from storage; the context itself is only created inside a user gesture.
  useEffect(() => {
    if (!hydrated) return;
    setSoundEnabled(store.settings.sound);
    installAudioUnlock();
  }, [hydrated, store.settings.sound]);

  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/q/") : path === href || (href !== "/friend" ? false : path.startsWith("/c/")));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[620px] flex-col px-4 pb-10">
      <header className="flex items-center justify-between pt-4 pb-2">
        <Link href="/" className="rounded-lg text-[28px] text-ink" aria-label="זרוקלי – לעמוד הראשי">
          <Wordmark />
        </Link>
        <div className="flex items-center gap-1 text-ink-2">
          <button
            type="button"
            onClick={() => {
              const on = !store.settings.sound;
              setStore((s) => ({ ...s, settings: { ...s.settings, sound: on } }));
              setSoundEnabled(on);
              if (on) {
                unlockAudio(); // we are inside the click gesture
                sfx.toggleOn();
              }
            }}
            className="rounded-full p-2 hover:bg-card hover:text-ink"
            aria-label={store.settings.sound ? "השתק צלילים" : "הפעל צלילים"}
            aria-pressed={store.settings.sound}
            title={store.settings.sound ? "צלילים פועלים" : "צלילים מושתקים"}
          >
            {hydrated && store.settings.sound ? <IconSoundOn /> : <IconSoundOff />}
          </button>
          <button
            type="button"
            onClick={() => setStore((s) => ({ ...s, settings: { ...s.settings, theme: theme === "dark" ? "light" : "dark" } }))}
            className="rounded-full p-2 hover:bg-card hover:text-ink"
            aria-label={theme === "dark" ? "מצב בהיר" : "מצב כהה"}
            title={theme === "dark" ? "מצב בהיר" : "מצב כהה"}
          >
            {hydrated && theme === "light" ? <IconMoon /> : <IconSun />}
          </button>
          <Link href="/stats" className="rounded-full p-2 hover:bg-card hover:text-ink" aria-label="סטטיסטיקות והישגים" title="סטטיסטיקות והישגים">
            <IconChart />
          </Link>
        </div>
      </header>
      <nav aria-label="מצבי משחק" className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 py-1">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active(n.href) ? "page" : undefined}
            className={`relative shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition ${
              active(n.href) ? "border-lime bg-lime text-lime-ink" : "border-line text-ink-2 hover:border-ink-3 hover:text-ink"
            }`}
          >
            {n.label}
            {n.href === "/daily" && hydrated && !dailyDone && !active(n.href) && (
              <span className="absolute -top-0.5 -left-0.5 h-2.5 w-2.5 rounded-full bg-lime ring-2 ring-bg" aria-label="(חדש היום)" />
            )}
          </Link>
        ))}
      </nav>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="mt-12 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-ink-3">
        <Link href="/about" className="hover:text-ink">איך משחקים</Link>
        <Link href="/about#sources" className="hover:text-ink">מאיפה המספרים</Link>
        <Link href="/submit" className="hover:text-ink">הצע שאלה</Link>
        <span>אין לך מושג? זרוק מספר.</span>
      </footer>
      <Toasts />
    </div>
  );
}
