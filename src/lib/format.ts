/** Number formatting for Hebrew UI. All outputs use Western digits and "," thousands separators. */

const SCALES: [number, string][] = [
  [1e15, "קוודריליון"],
  [1e12, "טריליון"],
  [1e9, "מיליארד"],
  [1e6, "מיליון"],
];

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** Round to `sig` significant digits without float noise. */
export function toSignificant(value: number, sig = 3): number {
  if (value === 0 || !Number.isFinite(value)) return value;
  return Number(value.toPrecision(sig));
}

const grouping = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function groupInt(v: number): string {
  return grouping.format(Math.round(v));
}

/** Human short form: 2.5 מיליון, 13,400, 0.004, 7.9 מיליארד. */
export function formatHuman(value: number, sig = 3): string {
  if (!Number.isFinite(value)) return "∞";
  const abs = Math.abs(value);
  if (abs >= 1e18) return formatScientific(value, sig);
  for (const [scale, word] of SCALES) {
    if (abs >= scale) {
      const n = toSignificant(value / scale, sig);
      // 1,250 מיליארד looks odd; use the larger scale when available (handled by order).
      return `${trimZeros(n >= 1000 ? groupInt(n) : String(n))} ${word}`;
    }
  }
  if (abs >= 1000) return groupInt(abs >= 1e4 ? toSignificant(value, Math.max(sig, 4)) : value);
  if (abs >= 1) return trimZeros(String(toSignificant(value, Math.max(sig, 3))));
  return trimZeros(String(toSignificant(value, sig)));
}

/** Exact-ish full digits for a guess echo: 2,500,000. Falls back to human for huge/tiny values. */
export function formatFull(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e15 || (abs > 0 && abs < 1e-4)) return formatHuman(value, 4);
  if (abs >= 1000) return groupInt(value);
  return trimZeros(String(toSignificant(value, 6)));
}

const SUPERSCRIPT: Record<string, string> = {
  "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
};

export function formatScientific(value: number, sig = 3): string {
  const [mant, exp] = value.toExponential(sig - 1).split("e");
  const e = String(Number(exp)).split("").map((c) => SUPERSCRIPT[c] ?? c).join("");
  return `${trimZeros(mant)}×10${e}`;
}

/** Error multiplier text: 1.05, 2.4, 37, 1,475, 2.3 מיליון. */
export function formatFactor(factor: number): string {
  if (factor < 1.1) return factor.toFixed(2);
  if (factor < 10) return factor.toFixed(1).replace(/\.0$/, "");
  if (factor < 1e6) return groupInt(factor);
  return formatHuman(factor, 2);
}

/** Pluralization-free unit join: "206 עצמות". Unit may be empty. */
export function withUnit(text: string, unit?: string): string {
  return unit ? `${text} ${unit}` : text;
}
