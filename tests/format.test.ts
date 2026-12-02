import { describe, expect, it } from "vitest";
import { formatFactor, formatFull, formatHuman } from "@/lib/format";

describe("format", () => {
  it("human", () => {
    expect(formatHuman(206)).toBe("206");
    expect(formatHuman(1300)).toBe("1,300");
    expect(formatHuman(13437)).toBe("13,440");
    expect(formatHuman(2.5e6)).toBe("2.5 מיליון");
    expect(formatHuman(86e9)).toBe("86 מיליארד");
    expect(formatHuman(7.9e12)).toBe("7.9 טריליון");
    expect(formatHuman(3e15)).toBe("3 קוודריליון");
    expect(formatHuman(1e21)).toBe("1×10²¹");
    expect(formatHuman(0.0042)).toBe("0.0042");
    expect(formatHuman(6.5)).toBe("6.5");
  });
  it("full", () => {
    expect(formatFull(2500000)).toBe("2,500,000");
    expect(formatFull(2.5)).toBe("2.5");
  });
  it("factor", () => {
    expect(formatFactor(1.0523)).toBe("1.05");
    expect(formatFactor(2.44)).toBe("2.4");
    expect(formatFactor(3)).toBe("3");
    expect(formatFactor(37.4)).toBe("37");
    expect(formatFactor(1475)).toBe("1,475");
    expect(formatFactor(2.3e7)).toBe("23 מיליון");
  });
});
