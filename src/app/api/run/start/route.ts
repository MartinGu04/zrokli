export const dynamic = "force-dynamic";
import { bad, json, readBody } from "@/server/http";
import { startRun } from "@/server/runs";

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return bad("בקשה לא תקינה");
  const res =
    body.kind === "daily"
      ? startRun({ kind: "daily" })
      : body.kind === "challenge"
        ? startRun({ kind: "challenge", set: typeof body.set === "string" ? body.set : undefined })
        : { error: "סוג ריצה לא מוכר" };
  if ("error" in res) return bad(res.error, 404);
  return json(res);
}
