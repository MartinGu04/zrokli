export const dynamic = "force-dynamic";
import { getQuestion, pickNext, toPublic } from "@/server/bank";
import { bad, json, readBody } from "@/server/http";
import { FREE_MODES, isFreeMode } from "@/server/modes";

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return bad("בקשה לא תקינה");
  const mode = isFreeMode(body.mode) ? body.mode : "free";
  const cfg = FREE_MODES[mode];
  if (body.first !== undefined) {
    const q = getQuestion(body.first);
    if (q && (!cfg.categories || cfg.categories.includes(q.category))) return json({ question: toPublic(q), exhausted: false });
  }
  const seenList = Array.isArray(body.seen) ? body.seen.filter((x): x is string => typeof x === "string").slice(-5000) : [];
  const seen = new Set(seenList);
  const streak = typeof body.streak === "number" && body.streak >= 0 ? Math.min(body.streak, 10_000) : 0;
  const lastCategory = typeof body.last === "string" ? body.last : undefined;
  const recentCategories = Array.isArray(body.recentCats) ? body.recentCats.filter((x): x is string => typeof x === "string").slice(-3) : [];
  const opening = body.opening === true && streak === 0;
  const picked = pickNext({ seen, recent: seenList, streak, filter: { categories: cfg.categories as never }, lastCategory, recentCategories, opening });
  if (!picked) return bad("אין שאלות זמינות", 503);
  return json({ question: toPublic(picked.question), exhausted: picked.exhausted });
}
