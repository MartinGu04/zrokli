/** ZROKLI wordmark: "זרוקל" + the yod replaced by a thrown lime ball. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-start font-black leading-none tracking-tight ${className}`} aria-label="זרוקלי">
      <span aria-hidden>זרוקל</span>
      <span aria-hidden className="relative ms-[0.2em] mt-[0.02em] inline-block h-[0.36em] w-[0.36em]">
        <span className="absolute inset-0 rounded-full bg-lime shadow-[0_0_18px_var(--lime)]" />
        <span className="absolute top-[28%] left-[118%] h-[0.07em] w-[0.14em] rounded-full bg-lime/60" />
        <span className="absolute top-[60%] left-[114%] h-[0.05em] w-[0.09em] rounded-full bg-lime/35" />
      </span>
    </span>
  );
}
