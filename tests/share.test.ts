import { describe, expect, it } from "vitest";
import { challengeShareText, dailyShareText, questionShareText } from "@/lib/shareText";

describe("share texts are spoiler-free", () => {
  it("daily", () => {
    const t = dailyShareText({ number: 1, emoji: "🟩🟨🟩🟩🟥", score: 387, url: "https://x.test/daily" });
    expect(t).toContain("זרוקלי #001");
    expect(t).toContain("🟩 🟨 🟩 🟩 🟥");
    expect(t).toContain("387/500 נקודות");
    expect(t).toContain("https://x.test/daily");
  });
  it("question share has no numbers besides the question", () => {
    const t = questionShareText({ question: "כמה עצמות יש בשלד של אדם בוגר?", category: "body", emoji: "🟩", url: "https://x.test/q/body-001" });
    expect(t).not.toMatch(/206/);
  });
  it("challenge", () => {
    expect(challengeShareText({ name: "דני", score: 352, emoji: "🎯🟩🟩🟨🟥", url: "u" })).toContain("דני עשה 352/500");
  });
});
