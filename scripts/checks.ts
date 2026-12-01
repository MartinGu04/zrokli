/**
 * Semantic verification checks (v1.1). These run on the *context* around each evidence
 * snippet in the fetched source, not just on the presence of the snippet:
 *
 *   value   – facts: the answer appears in the source context (±7%, or inside a quoted range,
 *             allowing SI-prefix conversions ×1000 / ÷1000 / ×10⁶ / ÷10⁶)
 *   unit    – facts: the answer's unit (or a convertible one) appears in the context
 *   calc    – estimates: the final calculation step reproduces the answer (±15%)
 *   year    – a year mentioned in the question matches the question's reference year
 *   evidence– every evidence snippet carries words, not just a bare number
 *
 * Any failed hard check blocks publication. A question may carry `manualCheck` (a short note)
 * when a human verified a value the automatic parser cannot read (e.g. "a fifth" = 20%).
 */

export interface CheckInput {
  question: string;
  unit: string;
  answer: number;
  kind: "fact" | "estimate";
  year?: number;
  calculation?: string[];
  explanation: string;
  manualCheck?: string;
  evidence: string[]; // normalized evidence strings
  contexts: string[]; // normalized source text around each evidence match
}

export interface CheckResult {
  value: "ok" | "fail" | "manual" | "n/a";
  unit: "ok" | "fail" | "manual" | "n/a";
  calc: "ok" | "fail" | "n/a";
  year: "ok" | "fail" | "n/a";
  evidence: "ok" | "fail";
  notes: string[];
}

const SCALE: Record<string, number> = {
  thousand: 1e3,
  million: 1e6,
  billion: 1e9,
  trillion: 1e12,
  quadrillion: 1e15,
  quintillion: 1e18,
  sextillion: 1e21,
  lakh: 1e5,
  "אלף": 1e3,
  "אלפים": 1e3,
  "מיליון": 1e6,
  "מיליארד": 1e9,
  "טריליון": 1e12,
  "קוודריליון": 1e15,
};

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, dozen: 12,
};
const SCALE_RE = "thousand|million|billion|trillion|quadrillion|quintillion|sextillion|lakh|אלף|אלפים|מיליון|מיליארד|טריליון|קוודריליון";

/** Spelled-out numbers → digits; "100–400 billion" → "100 billion – 400 billion". */
export function prepareNumbers(text: string): string {
  let t = " " + text + " ";
  t = t.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(one|two|three|four|five|six|seven|eight|nine)\b/g, (_, a, b) => String(WORDS[a] + WORDS[b]));
  t = t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|dozen)\b/g, (w) => String(WORDS[w]));
  t = t.replace(new RegExp(`\\ba (hundred|${SCALE_RE})\\b`, "g"), "1 $1");
  t = t.replace(/(\d+(?:\.\d+)?) hundred\b/g, (_, n) => String(Number(n) * 100));
  t = t.replace(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:–|-|to|and)\\s*(?:about |around |nearly )?(\\d+(?:\\.\\d+)?)\\s*(${SCALE_RE})`, "g"), "$1 $3 – $2 $3");
  return t;
}

/** Extracts numbers (with scale words and "× 10 n" scientific notation) from normalized text. */
export function extractNumbers(raw: string): number[] {
  const text = prepareNumbers(raw);
  const out: number[] = [];
  const re = /(\d+(?:\.\d+)?)(?:\s*(?:×|x)\s*10\s*(-?\d{1,3}))?(?:\s*(thousand|million|billion|trillion|quadrillion|quintillion|sextillion|lakh|אלף|אלפים|מיליון|מיליארד|טריליון|קוודריליון))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let v = Number(m[1]);
    if (m[2] !== undefined) v *= Math.pow(10, Number(m[2]));
    if (m[3]) v *= SCALE[m[3]];
    if (Number.isFinite(v)) out.push(v);
  }
  return out;
}

const FACTORS = [1, 1e3, 1e-3, 1e6, 1e-6, 1e9, 1e-9];

/** Is `answer` supported by some number (or adjacent range) in the text? */
export function valueSupported(answer: number, text: string, tol = 0.07): boolean {
  const nums = extractNumbers(text);
  for (const n of nums) {
    for (const f of FACTORS) {
      const v = n * f;
      if (v > 0 && Math.abs(answer / v - 1) <= tol) return true;
    }
  }
  // ranges like "93–104", "between 12 and 16", "from 200 to about 1400"
  for (let i = 0; i + 1 < nums.length; i++) {
    for (const f of FACTORS) {
      const a = nums[i] * f;
      const b = nums[i + 1] * f;
      if (a > 0 && b > a && b / a <= 20 && answer >= a * (1 - tol) && answer <= b * (1 + tol)) return true;
    }
  }
  return false;
}

/** Hebrew unit → tokens that must appear (any of them) in the English/Hebrew source context. */
const UNIT_TOKENS: [RegExp, RegExp][] = [
  [/קמ"ש|קמ״ש/, /km\/h|mph|קמ"ש|קמ״ש/],
  [/ק"מ לשנייה|ק״מ לשנייה/, /km\/s|mi\/s|\bm\/s/],
  [/מטר לשנייה/, /m\/s|km\/h/],
  [/קמ"ר|קמ״ר/, /km ?2|km2|km²|sq ?mi|square kilomet|square mile|dunam|קמ"ר|קמ״ר|קילומטרים רבועים/],
  [/קמ"ק|קמ״ק/, /km ?3|km3|cubic kilomet|cu ?mi/],
  [/מ"ר|מ״ר/, /m ?2|m2|square met|sq ft/],
  [/ק"מ|ק״מ/, /\bkm\b|kilomet|\bmi\b|miles?\b|nmi|קילומטר|ק"מ|ק״מ/],
  [/מ"מ|מ״מ/, /\bmm\b|millimet|μm|\bin\b/],
  [/ס"מ|ס״מ/, /\bcm\b|centimet|\bin\b|inch/],
  [/^מטרים$|^מטר$/, /\bm\b|_m\b|metres?|meters?|\bft\b|feet|מטר/],
  [/ק"ג|ק״ג/, /\bkg\b|kilogram|\blb\b|pound|\bst\b|ק"ג|ק״ג|קילוגרם|ק״ג/],
  [/^טונות$|^טון$/, /tonnes?|\btons?\b|\bt\b|\bkg\b|טון/],
  [/גרם לסמ"ק|גרם לסמ״ק/, /g\/cm/],
  [/ק"ג לליטר|ק״ג לליטר/, /kg\/l/],
  [/^גרם$/, /\bg\b|grams?|\bkg\b/],
  [/מיליגרם|מ"ג|מ״ג/, /\bmg\b|milligram/],
  [/^ליטר$/, /litres?|liters?|\bl\b|gal|\bml\b|km ?3|m ?3|ליטר|קמ"ק/],
  [/^מיליוני שנים$/, /million years|mya/],
  [/^מיליארד שנים$/, /billion years/],
  [/^שנים$/, /years?|\byr\b|aged|שנים|שנה/],
  [/^חודשים$/, /months?|years/],
  [/^שבועות$/, /weeks?/],
  [/^ימים$/, /days?|\bd\b|ימים|יום/],
  [/^שעות$/, /hours?|\bh\b|days/],
  [/^דקות$/, /minutes?|\bmin\b/],
  [/מילישניות/, /milliseconds?|ms\b/],
  [/^שניות$/, /seconds?|\bs\b/],
  [/^אחוזים$/, /%|percent|per cent|a fifth|half|quarter|אחוז/],
  [/^דולר$/, /\$|dollars?|usd|us\$/],
  [/יורו/, /€|euros?/],
  [/כתרים/, /sek|krona|kronor/],
  [/גילדנים/, /guilders?|ƒ/],
  [/מעלות צלזיוס/, /°c|celsius|°f/],
  [/^מעלות$/, /°|degrees?/],
  [/קלווין/, /\bk\b|kelvins?/],
  [/הרץ/, /hz\b|hertz/],
  [/ג'יגה-הרץ/, /ghz/],
  [/וולט/, /volts?|\bv\b/],
  [/ניוטון/, /\bn\b|newtons?|lbf/],
  [/דונם/, /dunams?|דונם/],
  [/קראט/, /carats?/],
  [/מגה-בייט/, /\bmb\b|megabytes?|mib/],
  [/שנות אור/, /light-years?|ly\b|parsec/],
  [/מסות שמש/, /solar mass/],
  [/מאך/, /mach/],
  [/יחידות סקוביל/, /shu|scoville/],
  [/פעימות לדקה/, /beats per minute|bpm/],
  [/מילים בדקה/, /wpm|words per minute/],
];

/** Count nouns (bones, people, ants…) have no measurable unit to check. */
export function unitTokens(unit: string): RegExp | null {
  for (const [u, t] of UNIT_TOKENS) if (u.test(unit)) return t;
  return null;
}

function lastNumberOf(line: string): number | null {
  // the value after the last ≈ or = sign, read with Hebrew/English scale words
  const parts = line.split(/≈|=/);
  if (parts.length < 2) return null;
  const tail = parts[parts.length - 1];
  const nums = extractNumbers(tail.replace(/(\d),(\d{3})/g, "$1$2").replace(/(\d),(\d{3})/g, "$1$2"));
  return nums.length ? nums[0] : null;
}

export function runChecks(c: CheckInput): CheckResult {
  const notes: string[] = [];
  const ctx = c.contexts.join(" … ");
  const r: CheckResult = { value: "n/a", unit: "n/a", calc: "n/a", year: "n/a", evidence: "ok", notes };

  // evidence must carry words, not a bare number
  for (const e of c.evidence) {
    if ((e.match(/[a-zא-ת]/gi) ?? []).length < 3) {
      r.evidence = "fail";
      notes.push(`evidence "${e}" is a bare value without context`);
    }
  }

  if (c.kind === "fact") {
    if (valueSupported(c.answer, ctx)) r.value = "ok";
    else if (c.manualCheck) {
      r.value = "manual";
      notes.push(`value verified manually: ${c.manualCheck}`);
    } else {
      r.value = "fail";
      notes.push(`answer ${c.answer} not found near the evidence`);
    }
    const tok = unitTokens(c.unit);
    if (tok) {
      r.unit = tok.test(ctx) ? "ok" : c.manualCheck ? "manual" : "fail";
      if (r.unit === "fail") notes.push(`unit "${c.unit}" not found near the evidence`);
      if (r.unit === "manual") notes.push(`unit verified manually: ${c.manualCheck}`);
    }
  } else {
    const steps = c.calculation ?? [];
    const lastVal = steps.length ? lastNumberOf(steps[steps.length - 1]) : null;
    if (lastVal === null) {
      r.calc = "fail";
      notes.push("last calculation step has no result after ≈ or =");
    } else {
      const ok = FACTORS.some((f) => Math.abs(c.answer / (lastVal * f) - 1) <= 0.15);
      r.calc = ok ? "ok" : "fail";
      if (!ok) notes.push(`calculation ends at ${lastVal}, answer is ${c.answer}`);
    }
  }

  const yearInQ = c.question.match(/\b(19[0-9]{2}|20[0-3][0-9])\b/g);
  if (yearInQ) {
    r.year = yearInQ.some((y) => Number(y) === c.year) ? "ok" : "fail";
    if (r.year === "fail") notes.push(`question mentions ${yearInQ.join(",")} but year is ${c.year}`);
  }
  return r;
}

export function checksPass(r: CheckResult): boolean {
  return r.value !== "fail" && r.unit !== "fail" && r.calc !== "fail" && r.year !== "fail" && r.evidence !== "fail";
}

/** Content words for semantic similarity (Hebrew prefixes and stop words stripped). */
const STOP = new Set(["כמה", "של", "את", "על", "יש", "זה", "הוא", "היא", "אם", "כל", "עם", "או", "גם", "לפי", "בערך", "ממוצע", "בממוצע", "אחד", "אחת", "מה", "לכל", "בכל", "בעולם", "אדם", "בשנה", "ביום"]);
export function contentWords(text: string): Set<string> {
  const words = text
    .replace(/[֑-ׇ]/g, "")
    .replace(/[^א-תa-z0-9 ]/gi, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 ? w.replace(/^(וה|שה|וב|ול|ומ|כש|מה|לה|בה|ה|ו|ב|ל|מ|ש|כ)/, "") : w))
    .filter((w) => w.length > 1 && !STOP.has(w));
  return new Set(words);
}
