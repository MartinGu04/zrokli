import { describe, expect, it } from "vitest";
import { parseGuess } from "@/lib/parse";

const ok = (s: string) => {
  const r = parseGuess(s);
  if (!r.ok) throw new Error(`expected ok for "${s}": ${r.error}`);
  return r.value;
};
const bad = (s: string) => {
  const r = parseGuess(s);
  expect(r.ok, `expected failure for "${s}"`).toBe(false);
};

describe("parseGuess", () => {
  it("plain numbers, separators, decimals", () => {
    expect(ok("206")).toBe(206);
    expect(ok("1,234,567")).toBe(1234567);
    expect(ok("2.5")).toBe(2.5);
    expect(ok(".5")).toBe(0.5);
    expect(ok("0.003")).toBe(0.003);
    expect(ok("  42  ")).toBe(42);
    expect(ok("1,000.75")).toBe(1000.75);
  });
  it("Hebrew magnitude words", () => {
    expect(ok("2.5 מיליון")).toBe(2.5e6);
    expect(ok("3 אלף")).toBe(3000);
    expect(ok("מיליון")).toBe(1e6);
    expect(ok("מיליארד")).toBe(1e9);
    expect(ok("חצי מיליון")).toBe(5e5);
    expect(ok("מיליון וחצי")).toBe(1.5e6);
    expect(ok("7 מיליארד")).toBe(7e9);
    expect(ok("2 טריליון")).toBe(2e12);
    expect(ok("3 מאות אלף")).toBe(3e5);
    expect(ok("מליון")).toBe(1e6);
    expect(ok("אלפיים")).toBe(2000);
    expect(ok("80 אלף")).toBe(80000);
  });
  it("English shorthand and scientific notation", () => {
    expect(ok("12k")).toBe(12000);
    expect(ok("3.5M")).toBe(3.5e6);
    expect(ok("2bn")).toBe(2e9);
    expect(ok("6e9")).toBe(6e9);
    expect(ok("1.5e-3")).toBeCloseTo(0.0015);
    expect(ok("10^6")).toBe(1e6);
    expect(ok("1.5×10^9")).toBe(1.5e9);
    expect(ok("1.5*10^9")).toBe(1.5e9);
    expect(ok("2 million")).toBe(2e6);
  });
  it("simple arithmetic", () => {
    expect(ok("8 מיליארד × 0.3")).toBeCloseTo(2.4e9);
    expect(ok("(2+3)*1000")).toBe(5000);
    expect(ok("100/4")).toBe(25);
    expect(ok("100÷4")).toBe(25);
    expect(ok("365*24")).toBe(8760);
  });
  it("very large and very small numbers", () => {
    expect(ok("1e30")).toBe(1e30);
    expect(ok("10^50")).toBe(1e50);
    expect(ok("0.000001")).toBe(1e-6);
  });
  it("rejects invalid input", () => {
    for (const s of ["", "   ", "0", "0.0", "-5", "-2 מיליון", "abc", "בננה", "1/0", "1e400", "10^999", "Infinity", "NaN", "2,5", "1,23,456", "2 3", "5 (2)", "((3)", "3+", "×5", "1e-20"]) bad(s);
  });
  it("gives Hebrew error messages", () => {
    const r = parseGuess("-3");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/[א-ת]/);
  });
});
