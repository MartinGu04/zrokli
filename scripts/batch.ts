/**
 * Compact authoring format → question JSON (then imported as "reviewed" for verification).
 *
 *   node --experimental-strip-types scripts/batch.ts content/batches/<file>.txt [--dry]
 *
 * One question per block, blocks separated by a blank line:
 *
 *   @ <category> <difficulty 1-3> <fact|estimate> [year]
 *   ? <Hebrew question ending with ?>
 *   s <absurd|surprising|everyday|other>   (editorial style)
 *   m <note>                        (manualCheck: what a human verified that the parser can't)
 *   u <unit>
 *   a <answer number>
 *   e <explanation>
 *   c <calculation step>            (repeatable)
 *   h <assumption>                  (repeatable)
 *   w <EnWikiTitle> | <evidence> | <evidence>…     (en.wikipedia.org source)
 *   hw <HeWikiTitle> | <evidence>…                  (he.wikipedia.org source)
 *   url <https://…> | <title> | <evidence>…         (any other source)
 *
 * Lines starting with # are comments. Escape a literal pipe inside evidence as \|.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

type Src = { title: string; url: string; evidence: string[] };

const file = process.argv[2];
const dry = process.argv.includes("--dry");
if (!file) throw new Error("usage: batch.ts <file.txt> [--dry]");
const text = readFileSync(file, "utf8");
const blocks = text.split(/\n\s*\n/).map((b) => b.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#")));

const out: Record<string, unknown>[] = [];
for (const lines of blocks) {
  if (!lines.length) continue;
  const q: Record<string, unknown> & { calculation: string[]; assumptions: string[]; sources: Src[] } = { calculation: [], assumptions: [], sources: [], status: "reviewed" };
  for (const raw of lines) {
    const line = raw.trim();
    const sp = line.indexOf(" ");
    const tag = sp === -1 ? line : line.slice(0, sp);
    const val = sp === -1 ? "" : line.slice(sp + 1).trim();
    const parts = () => val.split(/(?<!\\)\|/).map((x) => x.replace(/\\\|/g, "|").trim()).filter(Boolean);
    switch (tag) {
      case "@": {
        const [category, diff, kind, year] = val.split(/\s+/);
        Object.assign(q, { category, difficulty: Number(diff), kind });
        if (year) q.year = Number(year);
        break;
      }
      case "?": q.question = val; break;
      case "s": q.style = val; q.reviewed = "v1.1-he"; break;
      case "m": q.manualCheck = val; break;
      case "u": q.unit = val; break;
      case "a": q.answer = Number(val.replace(/[,_]/g, "")); break;
      case "e": q.explanation = val; break;
      case "c": q.calculation.push(val); break;
      case "h": q.assumptions.push(val); break;
      case "w": {
        const [t, ...ev] = parts();
        q.sources.push({ title: `${t.replace(/_/g, " ")} — Wikipedia`, url: `https://en.wikipedia.org/wiki/${encodeURI(t.replace(/ /g, "_"))}`, evidence: ev });
        break;
      }
      case "hw": {
        const [t, ...ev] = parts();
        q.sources.push({ title: `${t.replace(/_/g, " ")} — ויקיפדיה`, url: `https://he.wikipedia.org/wiki/${encodeURI(t.replace(/ /g, "_"))}`, evidence: ev });
        break;
      }
      case "url": {
        const [u, t, ...ev] = parts();
        q.sources.push({ title: t, url: u, evidence: ev });
        break;
      }
      default:
        throw new Error(`unknown tag "${tag}" in: ${line}`);
    }
  }
  if (!q.calculation.length) delete (q as Record<string, unknown>).calculation;
  if (!q.assumptions.length) delete (q as Record<string, unknown>).assumptions;
  if (q.unit === undefined) q.unit = "";
  out.push(q);
}

const tmpDir = path.resolve(import.meta.dirname, "../.cache/batches");
mkdirSync(tmpDir, { recursive: true });
const tmp = path.join(tmpDir, path.basename(file, ".txt") + ".json");
writeFileSync(tmp, JSON.stringify(out, null, 2));
console.log(`Parsed ${out.length} question(s) → ${tmp}`);
if (!dry) {
  execFileSync("node", ["--experimental-strip-types", path.resolve(import.meta.dirname, "questions.ts"), "import", tmp], { stdio: "inherit", env: { ...process.env, NODE_NO_WARNINGS: "1" } });
}
