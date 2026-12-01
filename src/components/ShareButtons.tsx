"use client";

import { useState } from "react";
import { IconCopy, IconShare, IconWhatsApp } from "./icons";
import { canNativeShare, copyText, nativeShare, whatsappUrl } from "./share";
import { useHydrated } from "./store";

export function ShareButtons({ text, compact = false }: { text: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const hydrated = useHydrated();
  const btn = "inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-card-2 px-3 py-2.5 text-sm font-bold text-ink transition hover:border-ink-3 active:scale-[0.97]";
  return (
    <div className="flex gap-2">
      <a href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer" className={btn} aria-label="שיתוף בוואטסאפ">
        <IconWhatsApp className="text-[#25D366]" />
        {!compact && <span>וואטסאפ</span>}
      </a>
      {hydrated && canNativeShare() && (
        <button type="button" className={btn} onClick={() => nativeShare(text)} aria-label="שיתוף">
          <IconShare />
          {!compact && <span>שיתוף</span>}
        </button>
      )}
      <button
        type="button"
        className={btn}
        onClick={async () => {
          if (await copyText(text)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }
        }}
        aria-label="העתקה"
      >
        <IconCopy />
        <span aria-live="polite">{copied ? "הועתק!" : compact ? "" : "העתקה"}</span>
      </button>
    </div>
  );
}
