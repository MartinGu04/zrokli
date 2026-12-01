export const dynamic = "force-dynamic";
import { parseGuess } from "@/lib/parse";
import { assess } from "@/lib/scoring";
import { getQuestion, toRevealed } from "@/server/bank";
import { bad, json, readBody } from "@/server/http";

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return bad("בקשה לא תקינה");
  const q = getQuestion(body.id);
  if (!q) return bad("השאלה לא נמצאה", 404);
  const parsed = parseGuess(String(body.guess ?? ""));
  if (!parsed.ok) return bad(parsed.error, 422);
  return json({ reveal: { ...toRevealed(q), guess: parsed.value, assessment: assess(parsed.value, q.answer) } });
}
