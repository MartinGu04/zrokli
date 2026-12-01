import { describe, expect, it } from "vitest";
import { allQuestions, dailyIds, decodeSet, pickNext, pickSet, toPublic } from "@/server/bank";
import { answerRun, readResult, sanitizeName, startRun } from "@/server/runs";
import { sign, verify } from "@/server/sign";
import { hash32, mulberry32 } from "@/lib/daily";

describe("signing", () => {
  it("round-trips and rejects tampering", () => {
    const t = sign({ a: 1 }, "p");
    expect(verify(t, "p")).toEqual({ a: 1 });
    expect(verify(t, "other")).toBeNull();
    const [body, mac] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ a: 2 })).toString("base64url") + "." + mac;
    expect(verify(forged, "p")).toBeNull();
    expect(verify(body + ".AAAA", "p")).toBeNull();
    expect(verify("garbage", "p")).toBeNull();
    expect(verify(123, "p")).toBeNull();
  });
});

describe("public payloads never contain answers", () => {
  it("toPublic strips answer/explanation/sources", () => {
    for (const q of allQuestions()) {
      const p = toPublic(q) as unknown as Record<string, unknown>;
      expect(Object.keys(p).sort()).toEqual(["category", "difficulty", "id", "question", "unit"]);
    }
  });
  it("run start payload has no answers", () => {
    const r = startRun({ kind: "daily" });
    if ("error" in r) throw new Error(r.error);
    const json = JSON.stringify(r.questions);
    expect(json).not.toMatch(/answer|explanation|sources/);
  });
});

describe("daily runs", () => {
  it("are deterministic per date and complete after 5 answers with a signed result", () => {
    const d = "2026-12-01";
    expect(dailyIds(d)).toEqual(dailyIds(d));
    expect(new Set(dailyIds(d)).size).toBe(5);
    const r = startRun({ kind: "daily", now: new Date("2026-12-01T10:00:00Z") });
    if ("error" in r) throw new Error(r.error);
    expect(r.date).toBe(d);
    expect(r.number).toBe(1);
    let token = r.token;
    let last: ReturnType<typeof answerRun> | undefined;
    for (let i = 0; i < 5; i++) {
      last = answerRun(token, 100, "דני");
      if ("error" in last) throw new Error(last.error);
      expect(last.index).toBe(i);
      token = last.token;
    }
    if (!last || "error" in last) throw new Error("no result");
    expect(last.done).toBe(true);
    const res = readResult(last.result!.token)!;
    expect(res.sc).toBe(res.p.reduce((a, b) => a + b, 0));
    expect(res.n).toBe("דני");
    expect([...res.e].length).toBe(5);
    // can't answer a sixth time, can't replay an old token's slot with a new guess... old token is still valid for its own index only
    const extra = answerRun(token, 5);
    expect("error" in extra && extra.status).toBe(409);
  });
  it("rejects forged run tokens", () => {
    const res = answerRun("eyJ2IjoxfQ.AAAAAAAAAAAAAAAAAAAAAA", 5);
    expect("error" in res).toBe(true);
  });
});

describe("challenges", () => {
  it("set codes round-trip and reject junk", () => {
    const ids = pickSet(mulberry32(hash32("t")));
    expect(decodeSet(ids.join("."))).toEqual(ids);
    expect(decodeSet("nope")).toBeNull();
    expect(decodeSet(ids.slice(0, 4).join("."))).toBeNull();
    expect(decodeSet([ids[0], ids[0], ids[1], ids[2], ids[3]].join("."))).toBeNull();
  });
  it("result tokens can't be edited", () => {
    expect(readResult("x.y")).toBeNull();
  });
  it("sanitizes nicknames", () => {
    expect(sanitizeName("  <b>דני</b>  ")).toBe("bדניb");
    expect(sanitizeName("https://evil.com")).toBe("evil.com");
    expect(sanitizeName("a".repeat(40))!.length).toBe(16);
    expect(sanitizeName("   ")).toBeUndefined();
  });
});

describe("survival selection", () => {
  it("avoids repeats while unseen questions remain", () => {
    const seen = new Set<string>();
    const n = allQuestions().length;
    for (let i = 0; i < n; i++) {
      const p = pickNext({ seen, streak: i, filter: {} })!;
      expect(p.exhausted).toBe(false);
      expect(seen.has(p.question.id)).toBe(false);
      seen.add(p.question.id);
    }
    expect(pickNext({ seen, streak: 0, filter: {} })!.exhausted).toBe(true);
  });
  it("ramps difficulty: easy first", () => {
    const p = pickNext({ seen: new Set(), streak: 0, filter: {} })!;
    expect(p.question.difficulty).toBe(1);
  });
});
