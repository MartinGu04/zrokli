import { describe, expect, it } from "vitest";
import { BAR_L, BAR_R0, barRange, barZones, crossedThresholds, fillSpans } from "@/lib/bar";

const zones = (R = BAR_R0) => barZones(R);

describe("directional fill", () => {
  it("underestimate fills only from the centre to the left marker", () => {
    const end = Math.log10(1 / 3.7);
    const spans = fillSpans(end, zones());
    expect(spans.length).toBeGreaterThan(0);
    for (const s of spans) {
      expect(s.from).toBeGreaterThanOrEqual(end - 1e-12);
      expect(s.to).toBeLessThanOrEqual(0);
    }
    expect(Math.min(...spans.map((s) => s.from))).toBeCloseTo(end, 12); // stops exactly at the marker
    expect(Math.max(...spans.map((s) => s.to))).toBeCloseTo(0, 12); // starts at the answer
  });

  it("overestimate fills only from the centre to the right marker", () => {
    const end = Math.log10(2.4);
    const spans = fillSpans(end, zones());
    for (const s of spans) {
      expect(s.from).toBeGreaterThanOrEqual(0);
      expect(s.to).toBeLessThanOrEqual(end + 1e-12);
    }
    expect(Math.max(...spans.map((s) => s.to))).toBeCloseTo(end, 12);
  });

  it("is contiguous and uses the zone colours along the way", () => {
    const end = Math.log10(37); // ×37: crosses direct, close, alive into out
    const spans = fillSpans(end, zones());
    expect(spans.map((s) => s.tier)).toEqual(["bul", "direct", "close", "alive", "out"]);
    for (let i = 1; i < spans.length; i++) expect(spans[i].from).toBeCloseTo(spans[i - 1].to, 12);
  });

  it("never touches the opposite side", () => {
    for (const r of [1.05, 1.5, 3, 9, 50, 1e6]) {
      expect(fillSpans(Math.log10(r), zones(barRange([Math.log10(r)]))).every((s) => s.from >= 0)).toBe(true);
      expect(fillSpans(Math.log10(1 / r), zones(barRange([Math.log10(1 / r)]))).every((s) => s.to <= 0)).toBe(true);
    }
  });

  it("exact guesses get no fill", () => {
    expect(fillSpans(0, zones())).toEqual([]);
    expect(fillSpans(Math.log10(1.01), zones(), true)).toEqual([]);
  });

  it("range expands to keep extreme guesses visible", () => {
    expect(barRange([0.2])).toBe(BAR_R0);
    expect(barRange([9])).toBeCloseTo(9.3);
    expect(barRange([-12, 0.5])).toBeCloseTo(12.3);
    const end = 9;
    const spans = fillSpans(end, zones(barRange([end])));
    expect(Math.max(...spans.map((s) => s.to))).toBeCloseTo(end, 12);
  });

  it("threshold crossings for sounds are ordered and only those actually passed", () => {
    expect(crossedThresholds(Math.log10(1.05))).toEqual([]);
    expect(crossedThresholds(Math.log10(1.5))).toEqual([BAR_L.direct]);
    expect(crossedThresholds(Math.log10(5))).toEqual([BAR_L.direct, BAR_L.close]);
    expect(crossedThresholds(Math.log10(1500))).toEqual([BAR_L.direct, BAR_L.close, BAR_L.alive, 2, 3]);
    expect(crossedThresholds(-Math.log10(1500)).length).toBe(5);
  });
});
