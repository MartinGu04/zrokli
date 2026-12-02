import { describe, expect, it } from "vitest";
import { checksPass, contentWords, extractNumbers, runChecks, unitTokens, valueSupported } from "../scripts/checks.ts";

const base = { question: "כמה עצמות יש בשלד של אדם בוגר?", unit: "עצמות", explanation: "206 עצמות.", evidence: ["around 206 bones by adulthood"] };

describe("number extraction", () => {
  it("reads scales, words, ranges and scientific notation", () => {
    expect(extractNumbers("100–400 billion stars")).toEqual([1e11, 4e11]);
    expect(extractNumbers("around three hundred million tonnes")).toEqual([3e8]);
    expect(extractNumbers("twelve times")).toEqual([12]);
    expect(extractNumbers("more than a million species")).toEqual([1e6]);
    expect(extractNumbers("20 × 10 15 ants")).toEqual([2e16]);
    expect(extractNumbers("10 מיליון תושבים")).toEqual([1e7]);
  });
  it("supports values, ranges and SI conversions but not unrelated numbers", () => {
    expect(valueSupported(100, "running at 93–104 km/h")).toBe(true);
    expect(valueSupported(1300, "weighs on average about 1.2–1.4 kg")).toBe(true); // grams vs kg
    expect(valueSupported(13.8, "13.8 billion years")).toBe(true);
    expect(valueSupported(500, "running at 93–104 km/h")).toBe(false);
  });
});

describe("semantic checks", () => {
  it("passes a well-sourced fact", () => {
    const r = runChecks({ ...base, answer: 206, kind: "fact", contexts: ["this total decreases to around 206 bones by adulthood"] });
    expect(checksPass(r)).toBe(true);
  });
  it("fails a fact whose answer is not in the source context", () => {
    const r = runChecks({ ...base, answer: 300, kind: "fact", contexts: ["around 206 bones by adulthood"] });
    expect(r.value).toBe("fail");
    expect(checksPass(r)).toBe(false);
  });
  it("accepts a documented manual check instead", () => {
    const r = runChecks({ ...base, answer: 20, kind: "fact", manualCheck: "a fifth = 20%", contexts: ["consumes a fifth of the energy"] });
    expect(r.value).toBe("manual");
    expect(checksPass(r)).toBe(true);
  });
  it("checks units in context", () => {
    expect(unitTokens("ק\"מ")!.test("about 6.5 km long")).toBe(true);
    expect(unitTokens("שקלים ישנים")).toBeNull(); // must not match "שנים"
    const r = runChecks({ ...base, unit: "ק\"מ", answer: 206, kind: "fact", contexts: ["206 bones"] });
    expect(r.unit).toBe("fail");
  });
  it("rejects bare-number evidence", () => {
    const r = runChecks({ ...base, answer: 206, kind: "fact", evidence: ["206"], contexts: ["206 bones"] });
    expect(r.evidence).toBe("fail");
  });
  it("verifies that estimate calculations end at the answer", () => {
    const ok = runChecks({ ...base, kind: "estimate", answer: 5000, calculation: ["14 × 365 ≈ 5,100 בשנה"], contexts: [] });
    expect(ok.calc).toBe("ok");
    const bad = runChecks({ ...base, kind: "estimate", answer: 41.5e9, calculation: ["4 קמ״ק = 4,000 מיליארד ליטר"], contexts: [] });
    expect(bad.calc).toBe("fail");
  });
  it("requires the reference year when the question names one", () => {
    expect(runChecks({ ...base, question: "כמה אורז יוצר ב-2023?", answer: 206, kind: "fact", contexts: ["206 bones"] }).year).toBe("fail");
    expect(runChecks({ ...base, question: "כמה אורז יוצר ב-2023?", year: 2023, answer: 206, kind: "fact", contexts: ["206 bones"] }).year).toBe("ok");
  });
  it("strips Hebrew prefixes for semantic similarity", () => {
    const a = contentWords("כמה עצמות יש בכף רגל אחת?");
    expect(a.has("עצמות")).toBe(true);
    expect(a.has("כמה")).toBe(false);
  });
});
