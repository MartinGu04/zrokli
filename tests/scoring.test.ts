import { describe, expect, it } from "vitest";
import { assess, directionOf, factorOf, scoreOf, survives, tierOf, TIER_EMOJI } from "@/lib/scoring";
import { directionText, pickReaction, reactionPool } from "@/lib/copy";

describe("factor", () => {
  it("is symmetric", () => {
    expect(factorOf(200, 100)).toBe(2);
    expect(factorOf(50, 100)).toBe(2);
    expect(factorOf(100, 100)).toBe(1);
  });
  it("throws on non-positive", () => {
    expect(() => factorOf(0, 1)).toThrow();
    expect(() => factorOf(1, -1)).toThrow();
  });
});

describe("tiers and boundaries", () => {
  const cases: [number, number, string][] = [
    [100, 100, "bul"],
    [102, 100, "bul"],
    [100, 102, "bul"],
    [102.1, 100, "direct"],
    [110, 100, "direct"],
    [100, 110, "direct"],
    [110.01, 100, "close"],
    [200, 100, "close"],
    [50, 100, "close"],
    [20, 10, "close"],
    [200.1, 100, "alive"],
    [1000, 100, "alive"],
    [10, 100, "alive"],
    [0.3, 3, "alive"],
    [1000.1, 100, "out"],
    [9.99, 100, "out"],
    [1e12, 1, "out"],
  ];
  it.each(cases)("guess %s vs answer %s → %s", (g, a, tier) => {
    expect(tierOf(factorOf(g, a))).toBe(tier);
  });
  it("×10 survives exactly at the boundary, ×2 in hardcore", () => {
    expect(survives(factorOf(1000, 100))).toBe(true);
    expect(survives(factorOf(1000.01, 100))).toBe(false);
    expect(survives(factorOf(200, 100), 2)).toBe(true);
    expect(survives(factorOf(201, 100), 2)).toBe(false);
    // float noise: 0.1*3 vs 0.3
    expect(survives(factorOf(0.1 * 3 * 10, 0.3))).toBe(true);
  });
});

describe("daily score", () => {
  it("maps log error linearly to 0–100", () => {
    expect(scoreOf(1)).toBe(100);
    expect(scoreOf(1.02)).toBe(100);
    expect(scoreOf(1.1)).toBe(98);
    expect(scoreOf(2)).toBe(85);
    expect(scoreOf(10)).toBe(50);
    expect(scoreOf(100)).toBe(0);
    expect(scoreOf(1e9)).toBe(0);
  });
  it("is symmetric and monotonic", () => {
    expect(assess(300, 100).score).toBe(assess(100, 300).score);
    let prev = 101;
    for (let f = 1; f < 200; f *= 1.3) {
      const s = scoreOf(f);
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });
});

describe("assessment and copy", () => {
  it("direction text in Hebrew", () => {
    expect(directionText(assess(240, 100))).toBe("פי 2.4 יותר מדי");
    expect(directionText(assess(100, 370))).toBe("פי 3.7 פחות מדי");
    expect(directionText(assess(100, 100))).toBe("בדיוק על המספר");
    expect(directionText(assess(147500, 100))).toBe("פי 1,475 יותר מדי");
    expect(directionText(assess(1.05, 1))).toBe("פי 1.05 יותר מדי");
  });
  it("direction", () => {
    expect(directionOf(5, 1)).toBe("high");
    expect(directionOf(1, 5)).toBe("low");
    expect(directionOf(1.01, 1)).toBe("exact");
  });
  it("log10 ratio sign: too low is negative (left)", () => {
    expect(assess(10, 100).log10Ratio).toBeCloseTo(-1);
    expect(assess(1000, 100).log10Ratio).toBeCloseTo(1);
  });
  it("emoji per tier", () => {
    expect(TIER_EMOJI.bul).toBe("🎯");
    expect(TIER_EMOJI.out).toBe("🟥");
  });
  it("reactions exist for every tier/direction and avoid repeats", () => {
    for (const [g, a] of [[100, 100], [105, 100], [150, 100], [60, 100], [500, 100], [20, 100], [5000, 100], [1, 100], [1e6, 1], [1, 1e6]]) {
      const as = assess(g, a);
      expect(reactionPool(as, as.tier !== "out").length).toBeGreaterThan(1);
      const first = pickReaction(as, as.tier !== "out", () => 0);
      expect(pickReaction(as, as.tier !== "out", () => 0, first)).not.toBe(first);
    }
  });
});
