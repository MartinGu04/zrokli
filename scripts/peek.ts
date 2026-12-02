/**
 * Authoring helper: show where a phrase/number appears in a (cached) source page.
 *   node --experimental-strip-types scripts/peek.ts <url> <regex> [context=80]
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeTextForPeek } from "./text.ts";

const [url, pattern, ctxArg] = process.argv.slice(2);
const ctx = Number(ctxArg ?? 80);
const CACHE = path.resolve(import.meta.dirname, "../.cache/sources");
mkdirSync(CACHE, { recursive: true });
const file = path.join(CACHE, createHash("sha1").update(url).digest("hex") + ".txt");
let text: string;
if (existsSync(file)) text = readFileSync(file, "utf8");
else {
  const res = await fetch(url, { headers: { "user-agent": "ZrokliQuestionVerifier/1.0 (authoring helper)" } });
  console.log("HTTP", res.status);
  text = normalizeTextForPeek(await res.text());
  if (res.ok) writeFileSync(file, text);
}
const re = new RegExp(pattern, "gi");
let m: RegExpExecArray | null;
let n = 0;
while ((m = re.exec(text)) && n < 12) {
  console.log("…" + text.slice(Math.max(0, m.index - ctx), m.index + m[0].length + ctx) + "…\n");
  n++;
}
if (!n) console.log("(no match)");
