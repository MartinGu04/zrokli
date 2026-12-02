/**
 * Parses a player's guess. Accepts:
 *   1234 · 1,234,567 · 2.5 · 0.003 · 6e9 · 1.5×10^9 · 10^6
 *   2.5 מיליון · 3 אלף · מיליון וחצי · חצי מיליארד · 12k · 3.5M · 2bn
 *   simple arithmetic: 8 מיליארד × 0.3 · (2+3)*1000 · 100/4
 * Rejects: empty, zero, negatives, infinity, NaN and anything ambiguous.
 * Never uses eval.
 */

export type ParseResult =
  | { ok: true; value: number }
  | { ok: false; error: string; empty?: boolean };

const MAGNITUDES: Record<string, number> = {
  // Hebrew
  "מאה": 1e2,
  "מאות": 1e2,
  "אלף": 1e3,
  "אלפים": 1e3,
  "אלפי": 1e3,
  "מיליון": 1e6,
  "מליון": 1e6,
  "מיליונים": 1e6,
  "מיליוני": 1e6,
  "מיליארד": 1e9,
  "מליארד": 1e9,
  "מיליארדים": 1e9,
  "מיליארדי": 1e9,
  "ביליון": 1e9,
  "טריליון": 1e12,
  "טריליונים": 1e12,
  "קוודריליון": 1e15,
  "קואדריליון": 1e15,
  // English / shorthand
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mil: 1e6,
  mn: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
  t: 1e12,
  tn: 1e12,
  trillion: 1e12,
  q: 1e15,
  quadrillion: 1e15,
};

/** Standalone Hebrew number words that act as numbers, not multipliers. */
const NUMBER_WORDS: Record<string, number> = {
  "חצי": 0.5,
  "רבע": 0.25,
  "מאתיים": 200,
  "אלפיים": 2000,
};

type Token =
  | { t: "num"; v: number }
  | { t: "mag"; v: number }
  | { t: "half" } // "וחצי" — adds half of the preceding magnitude
  | { t: "op"; v: "+" | "-" | "*" | "/" | "^" }
  | { t: "lp" }
  | { t: "rp" };

class ParseError extends Error {}

const NUM_RE = /^(\d[\d,]*(?:\.\d+)?|\.\d+)(?:[eE]([+-]?\d+))?/;
const WORD_RE = /^[a-zא-ת"'׳״]+/;

function normalize(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[‎‏‪-‮⁦-⁩]/g, "") // bidi marks
    .replace(/[   ]/g, " ")
    .replace(/[×xX✕✖·]/g, "*")
    .replace(/[÷:]/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/\*\*/g, "^")
    .toLowerCase()
    .trim();
}

function readNumber(src: string): number {
  if (src.includes(",")) {
    const [intPart] = src.split(".");
    if (!/^\d{1,3}(,\d{3})+$/.test(intPart)) {
      throw new ParseError("פסיק משמש רק להפרדת אלפים (למשל 1,250,000). לשבר עשרוני – נקודה.");
    }
  }
  return Number(src.replace(/,/g, ""));
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let s = input;
  while (s.length) {
    const ch = s[0];
    if (ch === " ") {
      s = s.slice(1);
      continue;
    }
    const num = NUM_RE.exec(s);
    if (num) {
      let v = readNumber(num[1]);
      if (num[2] !== undefined) v *= Math.pow(10, Number(num[2]));
      tokens.push({ t: "num", v });
      s = s.slice(num[0].length);
      continue;
    }
    if ("+-*/^".includes(ch)) {
      tokens.push({ t: "op", v: ch as "+" | "-" | "*" | "/" | "^" });
      s = s.slice(1);
      continue;
    }
    if (ch === "(") {
      tokens.push({ t: "lp" });
      s = s.slice(1);
      continue;
    }
    if (ch === ")") {
      tokens.push({ t: "rp" });
      s = s.slice(1);
      continue;
    }
    const word = WORD_RE.exec(s);
    if (word) {
      const w = word[0].replace(/["'׳״]/g, "");
      s = s.slice(word[0].length);
      if (w in MAGNITUDES) {
        tokens.push({ t: "mag", v: MAGNITUDES[w] });
        continue;
      }
      if (w in NUMBER_WORDS) {
        tokens.push({ t: "num", v: NUMBER_WORDS[w] });
        continue;
      }
      if (w === "וחצי") {
        tokens.push({ t: "half" });
        continue;
      }
      // Prefix ו ("and") before a number word: "מיליון ומאתיים אלף" is too exotic; reject clearly.
      throw new ParseError(`לא הבנו את "${word[0]}". נסו מספר כמו 2.5 מיליון או 12,000.`);
    }
    throw new ParseError(`התו "${ch}" לא נראה כמו חלק ממספר.`);
  }
  return tokens;
}

class Parser {
  private i = 0;
  constructor(private tokens: Token[]) {}

  parse(): number {
    const v = this.expr();
    if (this.i < this.tokens.length) throw new ParseError("משהו מיותר בסוף. רק מספר אחד בבקשה.");
    return v;
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private expr(): number {
    let v = this.term();
    for (;;) {
      const p = this.peek();
      if (p?.t === "op" && (p.v === "+" || p.v === "-")) {
        this.i++;
        const r = this.term();
        v = p.v === "+" ? v + r : v - r;
      } else return v;
    }
  }

  private term(): number {
    let v = this.power();
    for (;;) {
      const p = this.peek();
      if (p?.t === "op" && (p.v === "*" || p.v === "/")) {
        this.i++;
        const r = this.power();
        if (p.v === "/" && r === 0) throw new ParseError("חילוק באפס? יפה ניסיון.");
        v = p.v === "*" ? v * r : v / r;
      } else return v;
    }
  }

  private power(): number {
    const base = this.unary();
    const p = this.peek();
    if (p?.t === "op" && p.v === "^") {
      this.i++;
      const exp = this.power();
      if (Math.abs(exp) > 400) throw new ParseError("המספר הזה גדול מדי אפילו בשבילנו.");
      return Math.pow(base, exp);
    }
    return base;
  }

  private unary(): number {
    const p = this.peek();
    if (p?.t === "op" && p.v === "-") {
      this.i++;
      return -this.unary();
    }
    if (p?.t === "op" && p.v === "+") {
      this.i++;
      return this.unary();
    }
    return this.primary();
  }

  private primary(): number {
    const p = this.peek();
    let v: number;
    let sawMagnitude = false;
    if (!p) throw new ParseError("חסר מספר.");
    if (p.t === "num") {
      this.i++;
      v = p.v;
    } else if (p.t === "lp") {
      this.i++;
      v = this.expr();
      if (this.peek()?.t !== "rp") throw new ParseError("חסר סוגר.");
      this.i++;
    } else if (p.t === "mag") {
      v = 1; // "מיליון" alone means one million
    } else {
      throw new ParseError("חסר מספר.");
    }
    // trailing magnitudes: "2.5 מיליון", "3 אלף מיליון", "מיליון וחצי"
    let lastMag = 0;
    for (;;) {
      const n = this.peek();
      if (n?.t === "mag") {
        this.i++;
        v *= n.v;
        lastMag = n.v;
        sawMagnitude = true;
      } else if (n?.t === "half" && sawMagnitude) {
        this.i++;
        v += lastMag / 2;
      } else break;
    }
    const n = this.peek();
    if (n && (n.t === "num" || n.t === "lp")) {
      throw new ParseError("שני מספרים צמודים? הפרידו בפעולה (× או +), או כתבו מספר אחד.");
    }
    return v;
  }
}

export function parseGuess(raw: string): ParseResult {
  const input = normalize(raw ?? "");
  if (!input) return { ok: false, error: "צריך לזרוק מספר.", empty: true };
  if (input.length > 80) return { ok: false, error: "קצת ארוך מדי. מספר אחד מספיק." };
  let value: number;
  try {
    value = new Parser(tokenize(input)).parse();
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, error: e.message };
    return { ok: false, error: "לא הצלחנו לקרוא את המספר." };
  }
  if (!Number.isFinite(value)) return { ok: false, error: "אינסוף זה לא תשובה. נסו משהו סופי." };
  if (value === 0) return { ok: false, error: "אפס? אין דבר כזה כאן. כל התשובות חיוביות." };
  if (value < 0) return { ok: false, error: "רק מספרים חיוביים, בבקשה." };
  if (value < 1e-12) return { ok: false, error: "זה קטן מדי. כל התשובות גדולות מזה." };
  if (value > 1e200) return { ok: false, error: "זה גדול מדי. אף תשובה לא מתקרבת לזה." };
  return { ok: true, value };
}

/** True if the guess string is a plain number already (used to decide whether to show a preview). */
export function isPlainNumber(raw: string): boolean {
  return /^\s*\d+(\.\d+)?\s*$/.test(raw);
}
