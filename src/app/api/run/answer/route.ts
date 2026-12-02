export const dynamic = "force-dynamic";
import { parseGuess } from "@/lib/parse";
import { bad, json, readBody } from "@/server/http";
import { answerRun } from "@/server/runs";

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return bad("בקשה לא תקינה");
  const parsed = parseGuess(String(body.guess ?? ""));
  if (!parsed.ok) return bad(parsed.error, 422);
  const res = answerRun(body.token, parsed.value, body.name);
  if ("error" in res) return bad(res.error, res.status);
  return json(res);
}
