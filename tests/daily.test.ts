import { describe, expect, it } from "vitest";
import { addDays, dailyNumber, formatCountdown, hash32, jerusalemDateKey, mulberry32, msUntilNextDaily, seededShuffle } from "@/lib/daily";

describe("Jerusalem calendar", () => {
  it("rolls over at local midnight, not UTC", () => {
    // Winter (UTC+2): 21:59Z is 23:59 in Jerusalem, 22:00Z is 00:00 next day
    expect(jerusalemDateKey(new Date("2026-12-01T21:59:59Z"))).toBe("2026-12-01");
    expect(jerusalemDateKey(new Date("2026-12-01T22:00:00Z"))).toBe("2026-12-02");
    // Summer (UTC+3)
    expect(jerusalemDateKey(new Date("2027-07-01T20:59:59Z"))).toBe("2027-07-01");
    expect(jerusalemDateKey(new Date("2027-07-01T21:00:00Z"))).toBe("2027-07-02");
  });
  it("numbers days from launch", () => {
    expect(dailyNumber("2026-12-01")).toBe(1);
    expect(dailyNumber("2026-12-31")).toBe(31);
    expect(dailyNumber("2027-03-01")).toBe(91);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("countdown hits the next Jerusalem midnight, including DST days", () => {
    for (const iso of ["2026-12-01T10:00:00Z", "2027-03-25T12:00:00Z", "2027-03-26T12:00:00Z", "2027-10-30T12:00:00Z", "2027-07-01T20:59:00Z"]) {
      const now = new Date(iso);
      const ms = msUntilNextDaily(now);
      expect(ms).toBeGreaterThan(0);
      expect(ms).toBeLessThanOrEqual(25 * 3600_000);
      expect(jerusalemDateKey(new Date(now.getTime() + ms - 1500))).toBe(jerusalemDateKey(now));
      expect(jerusalemDateKey(new Date(now.getTime() + ms))).not.toBe(jerusalemDateKey(now));
    }
    expect(formatCountdown(3_723_000)).toBe("01:02:03");
  });
  it("seeded shuffle is deterministic", () => {
    const a = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], mulberry32(hash32("x")));
    const b = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], mulberry32(hash32("x")));
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
