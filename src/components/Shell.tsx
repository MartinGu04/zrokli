"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { jerusalemDateKey } from "@/lib/daily";
import { AudioControls } from "./AudioControls";
import { IconMenu, IconMoon, IconSun } from "./icons";
import { installAudioUnlock } from "./sound";
import { setStore, useHydrated, useStore } from "./store";
import { Toasts } from "./Toasts";
import { Wordmark } from "./Wordmark";

/** Secondary modes live in one small menu; free play is simply the home page. */
const MENU = [
  { href: "/friend", label: "זרוק על חבר", emoji: "🥊" },
  { href: "/party", label: "זרוק במסיבה", emoji: "🎉" },
  { href: "/play/hardcore", label: "ללא רחמים", emoji: "💀" },
  { href: "/stats", label: "השיאים וההישגים שלי", emoji: "🏆" },
  { href: "/about", label: "איך משחקים", emoji: "❓" },
  { href: "/submit", label: "יש לי שאלה מטורפת", emoji: "✍️" },
];

function ModesMenu() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => wrap.current && !wrap.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={wrap} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-full p-2 hover:bg-card hover:text-ink" aria-label="עוד" aria-expanded={open} title="עוד">
        <IconMenu />
      </button>
      {open && (
        <nav aria-label="עוד" className="anim-rise absolute top-11 left-0 z-40 w-60 overflow-hidden rounded-2xl border border-line bg-card py-1.5 shadow-[var(--shadow)]">
          {MENU.map((m) => (
            <Link key={m.href} href={m.href} className="flex items-center gap-3 px-4 py-2.5 text-[15px] text-ink hover:bg-card-2" aria-current={path === m.href ? "page" : undefined}>
              <span aria-hidden className="w-6 text-center">
                {m.emoji}
              </span>
              {m.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const store = useStore();
  const hydrated = useHydrated();
  const path = usePathname();
  const theme = store.settings.theme === "light" ? "light" : "dark";
  const dailyDone = hydrated && store.stats.daily.last === jerusalemDateKey();
  const onDaily = path === "/daily";

  useEffect(() => {
    if (hydrated) document.documentElement.dataset.theme = theme;
  }, [theme, hydrated]);

  // Audio context is only created inside a user gesture; preferences are applied by AudioControls.
  useEffect(() => {
    if (hydrated) installAudioUnlock();
  }, [hydrated]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[620px] flex-col px-4 pb-10">
      <header className="mb-4 flex items-center justify-between gap-2 pt-4 pb-1">
        {/* toasts live in the logo's slot: they never cover the game card or the header controls */}
        <div className="relative flex min-w-0 flex-1 items-center self-stretch">
          <Link href="/" className="rounded-lg text-[28px] text-ink" aria-label="זרוקלי – משחק חופשי" aria-current={path === "/" ? "page" : undefined}>
            <Wordmark />
          </Link>
          <Toasts />
        </div>
        <div data-header-controls className="flex shrink-0 items-center gap-1 text-ink-2">
          <Link
            href={onDaily ? "/" : "/daily"}
            className={`relative me-1 rounded-full border px-3 py-1.5 text-sm font-bold whitespace-nowrap transition ${
              onDaily ? "border-lime bg-lime text-lime-ink" : "border-line text-ink hover:border-ink-3"
            }`}
            aria-current={onDaily ? "page" : undefined}
          >
            {onDaily ? "חזרה לזריקות" : "היומית"}
            {hydrated && !dailyDone && !onDaily && <span className="absolute -top-0.5 -left-0.5 h-2.5 w-2.5 rounded-full bg-lime ring-2 ring-bg" aria-label="(עוד לא שיחקת היום)" />}
          </Link>
          <AudioControls />
          <button
            type="button"
            onClick={() => setStore((s) => ({ ...s, settings: { ...s.settings, theme: theme === "dark" ? "light" : "dark" } }))}
            className="rounded-full p-2 hover:bg-card hover:text-ink"
            aria-label={theme === "dark" ? "מצב בהיר" : "מצב כהה"}
            title={theme === "dark" ? "מצב בהיר" : "מצב כהה"}
          >
            {hydrated && theme === "light" ? <IconMoon /> : <IconSun />}
          </button>
          <ModesMenu />
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
      <footer className="mt-12 text-center text-xs text-ink-3">אין לך מושג? זרוק מספר.</footer>
    </div>
  );
}
