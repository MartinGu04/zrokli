"use client";

import { ACHIEVEMENTS, averageFactor } from "@/lib/achievements";
import { addDays, jerusalemDateKey } from "@/lib/daily";
import { formatFactor } from "@/lib/format";
import { recordShareText } from "@/lib/shareText";
import { emptyStats } from "@/lib/storage";
import { CATEGORIES, CATEGORY_IDS } from "@/lib/types";
import { origin } from "./share";
import { ShareButtons } from "./ShareButtons";
import { setStore, useHydrated, useStore } from "./store";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl bg-card-2 px-4 py-3">
      <div className="num text-3xl font-black tracking-tight text-ink">{value}</div>
      <div className="text-sm text-ink-2">{label}</div>
      {hint && <div className="text-xs text-ink-3">{hint}</div>}
    </div>
  );
}

export function StatsView() {
  const store = useStore();
  const hydrated = useHydrated();
  if (!hydrated) return <div className="h-96 animate-pulse rounded-[28px] bg-card" />;
  const s = store.stats;
  const avg = averageFactor(s.sumLog, s.answered);
  const today = jerusalemDateKey();
  const dailyStreak = s.daily.last === today || s.daily.last === addDays(today, -1) ? s.daily.streak : 0;
  const pct = (n: number) => (s.answered ? Math.round((100 * n) / s.answered) + "%" : "–");
  const unlocked = ACHIEVEMENTS.filter((a) => store.achievements[a.id]).length;

  return (
    <div className="space-y-6">
      <section className="rounded-[28px] border border-line bg-card p-5 shadow-[var(--shadow)] sm:p-7">
        <h1 className="text-3xl font-black tracking-tight">הסטטיסטיקות שלך</h1>
        <p className="mt-1 text-sm text-ink-3">נשמר רק במכשיר הזה. בלי חשבון, בלי שרת.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="שאלות שענית" value={s.answered} />
          <Stat label="רצף שיא (חופשי)" value={s.bestStreak.free} />
          <Stat label="טעות ממוצעת" value={avg ? `פי ${formatFactor(avg)}` : "–"} />
          <Stat label="בול (עד 2%)" value={s.bul} />
          <Stat label="בטווח פי 2" value={pct(s.close)} />
          <Stat label="שרדו (פי 10)" value={pct(s.survived)} />
          <Stat label="רצף ימים ביומית" value={dailyStreak} hint={`שיא: ${s.daily.bestStreak}`} />
          <Stat label="שיא יומי" value={s.daily.best ? `${s.daily.best}/500` : "–"} />
          <Stat label="ללא רחמים" value={s.bestStreak.hardcore} hint="רצף שיא" />
        </div>
        {s.answered > 0 && (
          <p className="mt-4 text-sm text-ink-2">
            {s.high > s.low * 1.3 ? "אתה נוטה להגזים כלפי מעלה. אופטימיסט." : s.low > s.high * 1.3 ? "אתה נוטה לנחש נמוך מדי. העולם גדול ממה שנדמה." : "אתה מאוזן להפליא בין גבוה לנמוך."}
          </p>
        )}
        {s.answered > 0 && (
          <div className="mt-4">
            <ShareButtons text={recordShareText({ best: s.bestStreak.free, answered: s.answered, avg: avg ? formatFactor(avg) : undefined, url: origin() })} />
          </div>
        )}
      </section>

      <section className="rounded-[28px] border border-line bg-card p-5 sm:p-7">
        <h2 className="text-xl font-black">באיזה תחום אתה הכי חזק</h2>
        <ul className="mt-4 space-y-3">
          {CATEGORY_IDS.map((c) => {
            const cs = s.byCategory[c];
            const f = cs ? averageFactor(cs.sumLog, cs.answered) : null;
            // score bar: ×1 → 100%, ×100 → 0%
            const w = f ? Math.max(4, Math.min(100, 100 * (1 - Math.log10(f) / 2))) : 0;
            return (
              <li key={c} className="grid grid-cols-[8.5rem_1fr_4.5rem] items-center gap-3 text-sm">
                <span className="truncate">
                  {CATEGORIES[c].emoji} {CATEGORIES[c].name}
                </span>
                <span className="h-2.5 overflow-hidden rounded-full bg-card-2">
                  <span className="block h-full rounded-full bg-lime" style={{ width: `${w}%` }} />
                </span>
                <span className="num text-start text-ink-2">{f ? `פי ${formatFactor(f)}` : "–"}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-ink-3">טעות ממוצעת (ממוצע גאומטרי). פס מלא = בול.</p>
      </section>

      <section className="rounded-[28px] border border-line bg-card p-5 sm:p-7">
        <h2 className="text-xl font-black">
          הישגים <span className="num text-ink-3">({unlocked}/{ACHIEVEMENTS.length})</span>
        </h2>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ACHIEVEMENTS.map((a) => {
            const at = store.achievements[a.id];
            return (
              <li key={a.id} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${at ? "bg-lime-soft" : "bg-card-2"}`}>
                <span className={`text-2xl ${at ? "" : "opacity-40 grayscale"}`} aria-hidden>
                  {a.emoji}
                </span>
                <span>
                  <span className={`block font-bold ${at ? "text-ink" : "text-ink-2"}`}>{a.name}</span>
                  <span className="block text-xs text-ink-2">{a.description}</span>
                </span>
                <span className="sr-only">{at ? "הושג" : "עדיין לא הושג"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <button
        type="button"
        className="mx-auto block text-xs text-ink-3 underline hover:text-t-out"
        onClick={() => {
          if (confirm("למחוק את כל הסטטיסטיקות וההישגים מהמכשיר הזה?")) setStore((st) => ({ ...st, stats: emptyStats(), achievements: {}, seen: {}, free: undefined }));
        }}
      >
        איפוס נתונים
      </button>
    </div>
  );
}

