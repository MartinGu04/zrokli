/**
 * ZROKLI question pipeline.
 *
 *   validate            schema + Hebrew + numeric + duplicate checks (exit 1 on errors)
 *   verify [ids|cat]    fetch every source, check evidence snippets, record results,
 *                       promote "reviewed" → "published" on success (demote on failure)
 *   build               write src/generated/bank.json (published + verified only) and
 *                       extend the frozen daily schedule
 *   report              write content/COVERAGE.md
 *   import <file.json>  append draft questions from a batch file (ids assigned automatically)
 *
 * Run with: node --experimental-strip-types scripts/questions.ts <command>
 * Network: set NODE_USE_ENV_PROXY=1 when behind an HTTPS proxy.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, CATEGORY_IDS, QUESTION_STYLES, STYLE_TARGET, type CategoryId, type Question, type QuestionStyle } from "../src/lib/types.ts";
import { htmlToText, normalizeText } from "./text.ts";
import { checksPass, contentWords, runChecks, type CheckResult } from "./checks.ts";
import { addDays, DAILY_SIZE, hash32, jerusalemDateKey, LAUNCH_DATE, mulberry32, seededShuffle } from "../src/lib/daily.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const QDIR = path.join(ROOT, "content/questions");
const VERIFY_FILE = path.join(ROOT, "content/verification.json");
const SCHEDULE_FILE = path.join(ROOT, "content/daily-schedule.json");
const BANK_FILE = path.join(ROOT, "src/generated/bank.json");
const CACHE_DIR = path.join(ROOT, ".cache/sources");
const SCHEDULE_HORIZON_DAYS = 120;

// ---------------------------------------------------------------- loading

type FileQuestions = { file: string; questions: Question[] };

function loadAll(): FileQuestions[] {
  return readdirSync(QDIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ file: path.join(QDIR, f), questions: JSON.parse(readFileSync(path.join(QDIR, f), "utf8")) as Question[] }));
}

function saveFile(fq: FileQuestions) {
  writeFileSync(fq.file, JSON.stringify(fq.questions, null, 2) + "\n");
}

interface VerificationRecord {
  ok: boolean;
  hash: string;
  checkedAt: string;
  sources: { url: string; status: number | string; missing: string[] }[];
  checks?: CheckResult;
}
type VerificationDb = Record<string, VerificationRecord>;

function loadVerification(): VerificationDb {
  return existsSync(VERIFY_FILE) ? JSON.parse(readFileSync(VERIFY_FILE, "utf8")) : {};
}

/** Changes to the answer or sources invalidate an earlier verification. */
function contentHash(q: Question): string {
  const h = createHash("sha256");
  h.update(JSON.stringify({ v: 2, a: q.answer, u: q.unit, k: q.kind, y: q.year, c: q.calculation ?? [], m: (q as Question & { manualCheck?: string }).manualCheck ?? "", s: q.sources.map((s) => [s.url, s.evidence ?? []]) }));
  return h.digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------- validation

type Issue = { id: string; level: "error" | "warn"; msg: string };

const HEB = /[א-ת]/g;
const NIQQUD = /[֑-ׇ]/g;

function sigDigits(n: number): number {
  const s = n.toExponential(12).split("e")[0].replace(".", "").replace(/0+$/, "");
  return s.replace(/^-/, "").length;
}

function normalizeQ(text: string): string {
  return text
    .replace(NIQQUD, "")
    .replace(/[^א-תa-z0-9 ]/gi, " ")
    .replace(/\b(כמה|של|את|על|אם|כל|יש|זה|הוא|היא|אחד|אחת|ממוצע|ממוצעת|בממוצע)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(s: string): Set<string> {
  const t = new Set<string>();
  const x = ` ${s} `;
  for (let i = 0; i < x.length - 2; i++) t.add(x.slice(i, i + 3));
  return t;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

export function validateQuestion(q: Question): Issue[] {
  const out: Issue[] = [];
  const err = (msg: string) => out.push({ id: q.id, level: "error", msg });
  const warn = (msg: string) => out.push({ id: q.id, level: "warn", msg });

  if (!/^[a-z]+-\d{3,4}$/.test(q.id ?? "")) err(`bad id "${q.id}"`);
  if (!["draft", "reviewed", "published", "rejected"].includes(q.status)) err(`bad status "${q.status}"`);
  if (!CATEGORY_IDS.includes(q.category)) err(`bad category "${q.category}"`);
  if (q.id && q.category && !q.id.startsWith(q.category + "-")) err(`id prefix must match category "${q.category}"`);
  if (![1, 2, 3].includes(q.difficulty)) err(`difficulty must be 1–3`);
  if (!["fact", "estimate"].includes(q.kind)) err(`kind must be fact|estimate`);
  if (q.style !== undefined && !(QUESTION_STYLES as readonly string[]).includes(q.style)) err(`bad style "${q.style}"`);
  if (q.status === "published" && !q.style) warn(`published question has no editorial style`);
  if (q.style === "absurd" && q.kind === "estimate" && !q.assumptions?.length) err(`absurd hypothetical needs explicit assumptions`);

  // numeric
  if (typeof q.answer !== "number" || !Number.isFinite(q.answer) || q.answer <= 0) err(`answer must be a positive finite number`);
  else if (q.kind === "estimate" && sigDigits(q.answer) > 3) warn(`estimate answer ${q.answer} has >3 significant digits (false precision?)`);
  else if (sigDigits(q.answer) > 5) warn(`answer ${q.answer} has >5 significant digits`);
  if (q.year !== undefined && (!Number.isInteger(q.year) || q.year < 1500 || q.year > 2030)) err(`bad year ${q.year}`);

  // Hebrew text quality
  const text = q.question ?? "";
  if ((text.match(HEB) ?? []).length < 8) err(`question must be Hebrew`);
  if (!text.trim().endsWith("?")) err(`question must end with "?"`);
  if (text !== text.trim() || /\s{2,}/.test(text)) err(`question has stray whitespace`);
  if (text.length < 15 || text.length > 170) err(`question length ${text.length} outside 15–170`);
  if (/[a-z]{3,}/i.test(text.replace(/(WhatsApp|YouTube|Google|Wikipedia|iPhone|Netflix|Spotify|Instagram|TikTok|Facebook|Lego|LEGO|Bamba|Wi-Fi|ChatGPT|Amazon|Apple|Microsoft|Excel|Windows|Tesla|Coca-Cola|Pepsi|McDonald's|IKEA|Nutella|Twitter|Bitcoin|Rubik|Monopoly|Tetris|Minecraft|Pokémon|Pokemon|Star Wars|Harry Potter|Titanic|Boeing|Airbus|Mount Everest|NBA|FIFA|Eurovision)/g, "")))
    warn(`question contains Latin words`);
  if (/!!|\?\?|\.\./.test(text)) warn(`repeated punctuation in question`);
  if (typeof q.unit !== "string" || q.unit.length > 30) err(`unit must be a string ≤30 chars`);
  else if (q.unit && (q.unit.match(HEB) ?? []).length === 0 && !/^(%|°C|km|kg)$/.test(q.unit)) warn(`unit "${q.unit}" is not Hebrew`);
  const ex = q.explanation ?? "";
  if ((ex.match(HEB) ?? []).length < 20) err(`explanation must be Hebrew`);
  if (ex.length < 40 || ex.length > 480) err(`explanation length ${ex.length} outside 40–480`);
  if (/\s{2,}/.test(ex)) warn(`explanation has double spaces`);

  if (/^באיזו שנה|^באיזה עשור|^מתי /.test(text)) err(`date-guessing questions don't work with ratio scoring`);
  if (!/\d/.test(ex)) warn(`explanation never states a number`);
  if (q.manualCheck !== undefined && (typeof q.manualCheck !== "string" || q.manualCheck.length < 8)) err(`manualCheck must explain what was verified`);

  // estimates must show their work
  if (q.kind === "estimate") {
    if (!q.calculation?.length) err(`estimate requires calculation steps`);
    if (!q.assumptions?.length) err(`estimate requires explicit assumptions`);
  }

  // sources
  if (!Array.isArray(q.sources) || q.sources.length === 0) err(`at least one source required`);
  else {
    for (const s of q.sources) {
      if (!/^https:\/\/[^\s]+$/.test(s.url ?? "")) err(`source url must be https: ${s.url}`);
      if (!s.title || s.title.length < 3) err(`source title missing`);
      if (s.evidence && (!Array.isArray(s.evidence) || s.evidence.some((e) => typeof e !== "string" || e.trim().length < 2)))
        err(`evidence must be non-empty strings`);
    }
    if (!q.sources.some((s) => s.evidence?.length)) {
      (q.status === "published" ? err : warn)(`no evidence snippets — cannot be auto-verified`);
    }
  }
  return out;
}

export function findDuplicates(qs: Question[]): Issue[] {
  const live = qs.filter((q) => q.status !== "rejected");
  const grams = live.map((q) => ({ q, g: trigrams(normalizeQ(q.question)) }));
  const cw = new Map(live.map((q) => [q.id, contentWords(q.question)]));
  const out: Issue[] = [];
  for (let i = 0; i < grams.length; i++) {
    for (let j = i + 1; j < grams.length; j++) {
      const sim = jaccard(grams[i].g, grams[j].g);
      const a = grams[i].q;
      const b = grams[j].q;
      if (sim >= 0.72) out.push({ id: b.id, level: "error", msg: `near-duplicate of ${a.id} (similarity ${sim.toFixed(2)})` });
      else if (sim >= 0.55) out.push({ id: b.id, level: "warn", msg: `similar to ${a.id} (similarity ${sim.toFixed(2)})` });
      if (a.answer === b.answer && a.unit === b.unit && a.category === b.category)
        out.push({ id: b.id, level: "warn", msg: `same answer+unit as ${a.id}` });
      // same sourced fact asked twice: shared source + identical evidence + answers within 10% + same unit
      if (a.kind === "fact" && b.kind === "fact" && a.unit === b.unit && Math.abs(a.answer / b.answer - 1) <= 0.1) {
        const ev = (q: Question) => new Set(q.sources.flatMap((s) => (s.evidence ?? []).map((e) => s.url + "|" + e)));
        const ea = ev(a);
        if ([...ev(b)].some((e) => ea.has(e))) out.push({ id: b.id, level: "error", msg: `asks the same sourced fact as ${a.id}` });
      }
      // semantic: mostly the same content words and the same unit
      const wa = cw.get(a.id)!;
      const wb = cw.get(b.id)!;
      let inter = 0;
      for (const w of wa) if (wb.has(w)) inter++;
      const js = inter / (wa.size + wb.size - inter || 1);
      if (sim < 0.55 && js >= 0.6 && a.unit === b.unit) out.push({ id: b.id, level: "warn", msg: `semantically similar to ${a.id} (${js.toFixed(2)})` });
    }
  }
  return out;
}

function validateAll(files = loadAll()): { issues: Issue[]; all: Question[] } {
  const all = files.flatMap((f) => f.questions);
  const issues: Issue[] = [];
  const seen = new Map<string, string>();
  for (const f of files) {
    for (const q of f.questions) {
      issues.push(...validateQuestion(q));
      if (seen.has(q.id)) issues.push({ id: q.id, level: "error", msg: `duplicate id (also in ${seen.get(q.id)})` });
      seen.set(q.id, path.basename(f.file));
    }
  }
  issues.push(...findDuplicates(all));
  return { issues, all };
}

function printIssues(issues: Issue[]) {
  for (const i of issues) console.log(`${i.level === "error" ? "✖" : "⚠"} ${i.id}: ${i.msg}`);
  const errors = issues.filter((i) => i.level === "error").length;
  console.log(`\n${errors} error(s), ${issues.length - errors} warning(s)`);
  return errors;
}

// ---------------------------------------------------------------- verification

const UA = "ZrokliQuestionVerifier/1.0 (question-bank source checker; https://github.com/martingu04/zrokli)";

async function fetchSource(url: string, refresh: boolean): Promise<{ status: number | string; text: string }> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, createHash("sha1").update(url).digest("hex") + ".txt");
  if (!refresh && existsSync(file)) return { status: 200, text: readFileSync(file, "utf8") };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow", signal: AbortSignal.timeout(30_000) });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return { status: res.status, text: "" };
      const text = normalizeText(htmlToText(await res.text()));
      writeFileSync(file, text);
      return { status: res.status, text };
    } catch (e) {
      if (attempt === 2) return { status: String((e as Error).message ?? e), text: "" };
    }
  }
  return { status: "retries exhausted", text: "" };
}

async function verifyQuestions(filter: (q: Question) => boolean, refresh: boolean) {
  const files = loadAll();
  const db = loadVerification();
  const targets = files.flatMap((f) => f.questions).filter((q) => q.status !== "rejected" && filter(q));
  const urls = [...new Set(targets.flatMap((q) => q.sources.map((s) => s.url)))];
  console.log(`Verifying ${targets.length} question(s) across ${urls.length} source URL(s)…`);
  const pages = new Map<string, { status: number | string; text: string }>();
  let idx = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (idx < urls.length) {
        const u = urls[idx++];
        pages.set(u, await fetchSource(u, refresh));
      }
    }),
  );
  let pass = 0;
  for (const q of targets) {
    const contexts: string[] = [];
    const evidence: string[] = [];
    const sources = q.sources.map((s) => {
      const page = pages.get(s.url)!;
      const missing: string[] = [];
      for (const e of s.evidence ?? []) {
        const ne = normalizeText(e);
        evidence.push(ne);
        const at = page.status === 200 ? page.text.indexOf(ne) : -1;
        if (at < 0) missing.push(e);
        // context window around the match: the sentence-ish region the claim lives in
        else contexts.push(page.text.slice(Math.max(0, at - 160), at + ne.length + 160));
      }
      return { url: s.url, status: page.status, missing };
    });
    const found = q.sources.some((s) => s.evidence?.length) && sources.every((s) => s.status === 200 && s.missing.length === 0);
    const checks = runChecks({
      question: q.question,
      unit: q.unit,
      answer: q.answer,
      kind: q.kind,
      year: q.year,
      calculation: q.calculation,
      explanation: q.explanation,
      manualCheck: (q as Question & { manualCheck?: string }).manualCheck,
      evidence,
      contexts,
    });
    const ok = found && checksPass(checks);
    db[q.id] = { ok, hash: contentHash(q), checkedAt: new Date().toISOString().slice(0, 10), sources, checks };
    if (ok) pass++;
    else if (!found) console.log(`✖ ${q.id}: ${sources.filter((s) => s.status !== 200 || s.missing.length).map((s) => `${s.url} [${s.status}] missing: ${JSON.stringify(s.missing)}`).join(" | ")}`);
    else console.log(`✖ ${q.id} (checks): ${checks.notes.filter((n) => !n.startsWith("value verified")).join("; ")}`);
  }
  // promote / demote
  let promoted = 0;
  let demoted = 0;
  for (const f of files) {
    let changed = false;
    for (const q of f.questions) {
      const rec = db[q.id];
      if (!rec || !targets.includes(q)) continue;
      const hasErrors = validateQuestion(q).some((i) => i.level === "error");
      if ((q.status === "reviewed") && rec.ok && !hasErrors) {
        q.status = "published";
        promoted++;
        changed = true;
      } else if (q.status === "published" && (!rec.ok || hasErrors)) {
        q.status = "reviewed";
        demoted++;
        changed = true;
      }
    }
    if (changed) saveFile(f);
  }
  const sorted = Object.fromEntries(Object.entries(db).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(VERIFY_FILE, JSON.stringify(sorted, null, 1) + "\n");
  console.log(`\n${pass}/${targets.length} verified. Promoted ${promoted}, demoted ${demoted}.`);
}

// ---------------------------------------------------------------- build

function publishable(all: Question[], db: VerificationDb): Question[] {
  return all.filter((q) => {
    if (q.status !== "published") return false;
    const rec = db[q.id];
    return !!rec && rec.ok && rec.hash === contentHash(q) && !validateQuestion(q).some((i) => i.level === "error");
  });
}

function extendSchedule(pub: Question[]): Record<string, string[]> {
  const schedule: Record<string, string[]> = existsSync(SCHEDULE_FILE) ? JSON.parse(readFileSync(SCHEDULE_FILE, "utf8")) : {};
  const pubIds = new Set(pub.map((q) => q.id));
  const today = jerusalemDateKey();
  // Past entries are frozen. Future entries whose questions were unpublished get regenerated.
  for (const [date, ids] of Object.entries(schedule)) {
    if (date > today && !ids.every((id) => pubIds.has(id))) delete schedule[date];
  }
  const used = new Set(Object.values(schedule).flat());
  const RAMP = [1, 1, 2, 2, 3];
  let date = LAUNCH_DATE;
  const end = addDays(today, SCHEDULE_HORIZON_DAYS);
  while (date <= end) {
    if (!schedule[date]) {
      const rand = mulberry32(hash32("zrokli-schedule:" + date));
      let pool = pub.filter((q) => !used.has(q.id));
      if (pool.length < 40) {
        // Recycle once the bank is exhausted: allow questions not used in the last 180 days.
        const recent = new Set(Object.entries(schedule).filter(([d]) => d >= addDays(date, -180)).flatMap(([, ids]) => ids));
        pool = pub.filter((q) => !recent.has(q.id));
      }
      const shuffled = seededShuffle(pool, rand);
      const chosen: Question[] = [];
      for (const d of RAMP) {
        const cats = new Set(chosen.map((q) => q.category));
        const pick =
          shuffled.find((q) => !chosen.includes(q) && q.difficulty === d && !cats.has(q.category)) ??
          shuffled.find((q) => !chosen.includes(q) && q.difficulty === d) ??
          shuffled.find((q) => !chosen.includes(q));
        if (pick) chosen.push(pick);
      }
      if (chosen.length === DAILY_SIZE) {
        schedule[date] = chosen.map((q) => q.id);
        chosen.forEach((q) => used.add(q.id));
      }
    }
    date = addDays(date, 1);
  }
  const sorted = Object.fromEntries(Object.entries(schedule).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(SCHEDULE_FILE, JSON.stringify(sorted, null, 0).replace(/\],"/g, '],\n"') + "\n");
  return sorted;
}

function build() {
  const { issues, all } = validateAll();
  const errors = issues.filter((i) => i.level === "error");
  const db = loadVerification();
  const pub = publishable(all, db);
  const blocked = new Set(errors.map((e) => e.id));
  const ship = pub.filter((q) => !blocked.has(q.id));
  if (ship.length < Number(process.env.ZROKLI_MIN_BANK ?? 25)) {
    console.error(`Only ${ship.length} publishable questions — refusing to build a bank this small.`);
    process.exit(1);
  }
  const schedule = extendSchedule(ship);
  const version = createHash("sha256").update(JSON.stringify(ship)).digest("hex").slice(0, 10);
  mkdirSync(path.dirname(BANK_FILE), { recursive: true });
  // Ship only what the server needs; evidence snippets stay in the repo.
  const questions = ship.map(({ id, category, difficulty, question, unit, answer, kind, explanation, calculation, assumptions, sources, year, style }) => ({
    id,
    category,
    difficulty,
    question,
    unit,
    answer,
    kind,
    explanation,
    calculation,
    assumptions,
    sources: sources.map(({ title, url }) => ({ title, url })),
    year,
    style,
  }));
  writeFileSync(BANK_FILE, JSON.stringify({ version, builtAt: new Date().toISOString(), questions, schedule }) + "\n");
  console.log(`Bank ${version}: ${ship.length} published questions (of ${all.length} total). Schedule: ${Object.keys(schedule).length} days.`);
  if (errors.length) console.log(`(${errors.length} validation error(s) excluded affected questions; run questions:validate)`);
}

// ---------------------------------------------------------------- report

function report() {
  const { issues, all } = validateAll();
  const db = loadVerification();
  const pub = new Set(publishable(all, db).map((q) => q.id));
  const lines: string[] = [];
  const total = (f: (q: Question) => boolean) => all.filter(f).length;
  lines.push(`# Question bank coverage`, ``, `Generated ${new Date().toISOString().slice(0, 10)} by \`npm run questions:report\`.`, ``);
  lines.push(`| | Count |`, `|---|---:|`);
  lines.push(`| Total authored | ${all.length} |`);
  lines.push(`| **Live (published + source-verified)** | **${pub.size}** |`);
  for (const s of ["published", "reviewed", "draft", "rejected"] as const) lines.push(`| status: ${s} | ${total((q) => q.status === s)} |`);
  lines.push(`| kind: documented fact (live) | ${total((q) => pub.has(q.id) && q.kind === "fact")} |`);
  lines.push(`| kind: calculated estimate (live) | ${total((q) => pub.has(q.id) && q.kind === "estimate")} |`);
  lines.push(``, `## By category (live / target)`, ``, `| Category | Live | Target | Progress | Easy | Medium | Hard |`, `|---|---:|---:|---|---:|---:|---:|`);
  for (const c of CATEGORY_IDS) {
    const live = all.filter((q) => q.category === c && pub.has(q.id));
    const t = CATEGORIES[c].target;
    const bar = "█".repeat(Math.round((10 * live.length) / t)).padEnd(10, "░");
    lines.push(`| ${CATEGORIES[c].emoji} ${CATEGORIES[c].name} (\`${c}\`) | ${live.length} | ${t} | ${bar} | ${live.filter((q) => q.difficulty === 1).length} | ${live.filter((q) => q.difficulty === 2).length} | ${live.filter((q) => q.difficulty === 3).length} |`);
  }
  const target = CATEGORY_IDS.reduce((a, c) => a + CATEGORIES[c].target, 0);
  lines.push(`| **Total** | **${pub.size}** | **${target}** | | | | |`);
  const liveQs = all.filter((q) => pub.has(q.id));
  const STYLE_NAME: Record<QuestionStyle, string> = { absurd: "Absurd hypotheticals & ridiculous comparisons", surprising: "Surprising real facts", everyday: "Creative everyday calculations", other: "Other" };
  lines.push(``, `## Editorial mix (live)`, ``, `| Style | Live | Share | Target share |`, `|---|---:|---:|---:|`);
  for (const st of QUESTION_STYLES) {
    const n = liveQs.filter((q) => q.style === st).length;
    lines.push(`| ${STYLE_NAME[st]} (\`${st}\`) | ${n} | ${liveQs.length ? Math.round((100 * n) / liveQs.length) : 0}% | ${Math.round(STYLE_TARGET[st] * 100)}% |`);
  }
  lines.push(`| Hebrew editorial review v1.1 | ${liveQs.filter((q) => q.reviewed).length} of ${liveQs.length} | | |`);
  lines.push(`| Retired in v1.1 review | ${all.filter((q) => q.retiredReason).length} | | |`);
  const hosts = new Map<string, number>();
  for (const q of all.filter((q) => pub.has(q.id))) for (const s of q.sources) hosts.set(new URL(s.url).host, (hosts.get(new URL(s.url).host) ?? 0) + 1);
  lines.push(``, `## Source hosts (live questions)`, ``, ...[...hosts].sort((a, b) => b[1] - a[1]).map(([h, n]) => `- ${h}: ${n}`));
  const live = all.filter((q) => pub.has(q.id));
  const c = (k: "value" | "unit" | "calc", v: string) => live.filter((q) => db[q.id]?.checks?.[k] === v).length;
  lines.push(``, `## Verification depth (live questions)`, ``,
    `Every live question passed: source fetched, every evidence snippet found, plus these semantic checks on the text around it:`, ``,
    `| Check | Passed | Manual | n/a |`, `|---|---:|---:|---:|`,
    `| Fact value appears in source context (±7% / range / SI prefix) | ${c("value", "ok")} | ${c("value", "manual")} | ${c("value", "n/a")} |`,
    `| Unit appears in source context (measurable units) | ${c("unit", "ok")} | – | ${c("unit", "n/a")} |`,
    `| Estimate: final calculation step reproduces the answer | ${c("calc", "ok")} | – | ${c("calc", "n/a")} |`,
    ``, `Primary/official hosts among sources: ${live.filter((q) => q.sources.some((s) => !/wikipedia\.org/.test(s.url))).length} questions cite a non-Wikipedia source.`);
  const failing = all.filter((q) => q.status !== "rejected" && db[q.id] && !db[q.id].ok);
  lines.push(``, `## Not live`, ``, `- Failed source verification: ${failing.length}`, `- Validation errors: ${new Set(issues.filter((i) => i.level === "error").map((i) => i.id)).size}`, `- Warnings: ${issues.filter((i) => i.level === "warn").length}`);
  writeFileSync(path.join(ROOT, "content/COVERAGE.md"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

// ---------------------------------------------------------------- import

function importBatch(file: string) {
  const batch = JSON.parse(readFileSync(path.resolve(file), "utf8")) as Partial<Question>[];
  const files = loadAll();
  const existing = files.flatMap((f) => f.questions);
  let added = 0;
  for (const raw of batch) {
    const cat = raw.category as CategoryId;
    if (!CATEGORY_IDS.includes(cat)) {
      console.error(`skipping (bad category): ${raw.question}`);
      continue;
    }
    let fq = files.find((f) => path.basename(f.file) === `${cat}.json`);
    if (!fq) {
      fq = { file: path.join(QDIR, `${cat}.json`), questions: [] };
      files.push(fq);
    }
    const max = Math.max(0, ...existing.filter((q) => q.category === cat).map((q) => Number(q.id.split("-")[1])));
    const q = { ...raw, id: `${cat}-${String(max + 1).padStart(3, "0")}`, status: raw.status === "reviewed" ? "reviewed" : "draft", origin: raw.origin ?? "editorial" } as Question;
    const dup = findDuplicates([...existing, q]).filter((i) => i.id === q.id && i.level === "error");
    if (dup.length) {
      console.error(`skipping duplicate: ${q.question} (${dup[0].msg})`);
      continue;
    }
    fq.questions.push(q);
    existing.push(q);
    added++;
  }
  for (const f of files) saveFile(f);
  console.log(`Imported ${added}/${batch.length} question(s). Run questions:validate, then questions:verify.`);
}

// ---------------------------------------------------------------- cli

const [cmd, ...args] = process.argv.slice(2);
if (import.meta.main ?? true) {
  switch (cmd) {
    case "validate": {
      const { issues } = validateAll();
      process.exit(printIssues(issues) ? 1 : 0);
    }
    case "verify": {
      const refresh = args.includes("--refresh");
      const sel = args.filter((a) => !a.startsWith("--"));
      const filter = (q: Question) => !sel.length || sel.includes(q.id) || sel.includes(q.category) || (sel.includes("pending") && q.status === "reviewed");
      await verifyQuestions(filter, refresh);
      break;
    }
    case "build":
      build();
      break;
    case "report":
      report();
      break;
    case "import":
      if (!args[0]) throw new Error("usage: import <file.json>");
      importBatch(args[0]);
      break;
    default:
      console.log("usage: questions.ts validate|verify [ids|category|pending] [--refresh]|build|report|import <file>");
  }
}
