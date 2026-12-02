import { describe, expect, it } from "vitest";
import { allQuestions, dailyIds, decodeSet, pickNext, pickSet, toPublic } from "@/server/bank";
import { answerRun, readResult, sanitizeName, startRun } from "@/server/runs";
import { sign, verify } from "@/server/sign";
import { hash32, mulberry32 } from "@/lib/daily";
import { anchorsOf } from "@/lib/anchors";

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

describe("survival selection (whole-pool weighted random)", () => {
  it("avoids repeats while unseen questions remain, then keeps recent ones out", () => {
    const seen = new Set<string>();
    const order: string[] = [];
    const n = allQuestions().length;
    for (let i = 0; i < n; i++) {
      const p = pickNext({ seen, recent: order, streak: i % 20, filter: {} })!;
      expect(p.exhausted).toBe(false);
      expect(seen.has(p.question.id)).toBe(false);
      seen.add(p.question.id);
      order.push(p.question.id);
    }
    const after = pickNext({ seen, recent: order, streak: 0, filter: {} })!;
    expect(after.exhausted).toBe(true);
    expect(order.slice(-60)).not.toContain(after.question.id);
  });

  it("independent sessions get independent first questions drawn from the whole bank", () => {
    const firsts = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const id = pickNext({ seen: new Set(), streak: 0, filter: {} })!.question.id;
      firsts.set(id, (firsts.get(id) ?? 0) + 1);
    }
    expect(firsts.size).toBeGreaterThan(220); // not a small hard-coded subset
    expect(Math.max(...firsts.values())).toBeLessThan(8);
    const ids = [...firsts.keys()];
    const qs = allQuestions().filter((q) => ids.includes(q.id));
    expect(new Set(qs.map((q) => q.difficulty)).size).toBe(3); // difficulty is a bias, not a filter
  });

  it("still ramps difficulty softly", () => {
    const easyShare = (streak: number) => {
      let easy = 0;
      for (let i = 0; i < 1500; i++) if (pickNext({ seen: new Set(), streak, filter: {} })!.question.difficulty === 1) easy++;
      return easy / 1500;
    };
    expect(easyShare(0)).toBeGreaterThan(easyShare(12) + 0.15);
  });

  it("does not produce category streaks", () => {
    const seen = new Set<string>();
    const cats: string[] = [];
    for (let i = 0; i < 300; i++) {
      const q = pickNext({ seen, streak: 5, filter: {}, recentCategories: cats.slice(-3) })!.question;
      seen.add(q.id);
      cats.push(q.category);
    }
    let runs3 = 0;
    for (let i = 2; i < cats.length; i++) if (cats[i] === cats[i - 1] && cats[i] === cats[i - 2]) runs3++;
    expect(runs3).toBeLessThan(6);
  });

  it("is reproducible only when a seed is injected (daily/challenge use seeded picks, free play doesn't)", () => {
    const a = pickNext({ seen: new Set(), streak: 0, filter: {}, rand: mulberry32(1) })!.question.id;
    const b = pickNext({ seen: new Set(), streak: 0, filter: {}, rand: mulberry32(1) })!.question.id;
    expect(a).toBe(b);
  });
});

describe("free play voice: absurd first, anchors spread out", () => {
  it("a fresh run always opens with an absurd question", () => {
    for (let i = 0; i < 200; i++) {
      const q = pickNext({ seen: new Set(), streak: 0, filter: {}, opening: true })!.question;
      expect(q.style).toBe("absurd");
    }
  });

  it("absurd questions are over-represented in free play", () => {
    const pool = allQuestions();
    const share = pool.filter((q) => q.style === "absurd").length / pool.length;
    let absurd = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) if (pickNext({ seen: new Set(), streak: 4, filter: {} })!.question.style === "absurd") absurd++;
    expect(absurd / N).toBeGreaterThan(share + 0.05);
  });

  it("a recurring anchor (e.g. the Kinneret) rarely comes back within the window", () => {
    const kin = allQuestions().filter((q) => anchorsOf(q.question).includes("kinneret"));
    expect(kin.length).toBeGreaterThan(1);
    let again = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      const p = pickNext({ seen: new Set([kin[0].id]), recent: [kin[0].id], streak: 4, filter: {} })!;
      if (anchorsOf(p.question.question).includes("kinneret")) again++;
    }
    const base = (kin.length - 1) / allQuestions().length;
    expect(again / N).toBeLessThan(base * 0.5);
  });
});
