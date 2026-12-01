import { describe, expect, it } from "vitest";
import { recordAnswer, recordDaily } from "@/lib/achievements";
import { assess } from "@/lib/scoring";
import { emptyStore, loadStore, migrate, saveStore, STORAGE_KEY } from "@/lib/storage";

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe("storage", () => {
  it("round-trips", () => {
    const st = memStorage();
    const s = emptyStore();
    s.stats.answered = 7;
    s.settings.musicVolume = 0.15;
    s.settings.muted = true;
    saveStore(s, st);
    expect(loadStore(st).stats.answered).toBe(7);
    expect(loadStore(st).settings.musicVolume).toBe(0.15);
    expect(loadStore(st).settings.muted).toBe(true);
  });
  it("survives corrupt JSON and backs it up", () => {
    const st = memStorage({ [STORAGE_KEY]: "{not json" });
    expect(loadStore(st)).toEqual(emptyStore());
    expect(st.m.get(STORAGE_KEY + ":corrupt")).toBe("{not json");
  });
  it("repairs wrong types and ignores unknown versions", () => {
    const s = migrate({ version: 1, settings: { sound: "yes", theme: "neon", fxVolume: 7, musicVolume: "loud", muted: "no" }, stats: { answered: "lots", bul: 3, bestStreak: { free: 9, hardcore: "x" } } });
    expect(s.settings.fxVolume).toBe(1); // clamped
    expect(s.settings.musicVolume).toBe(0.4); // default
    expect(s.settings.muted).toBe(false);
    expect(s.settings.theme).toBe("system");
    expect(s.stats.answered).toBe(0);
    expect(s.stats.bul).toBe(3);
    expect(s.stats.bestStreak.free).toBe(9);
    expect(s.stats.bestStreak.hardcore).toBe(0);
    expect(migrate({ version: 99, stats: { answered: 5 } }).stats.answered).toBe(0);
    expect(migrate(null)).toEqual(emptyStore());
  });
});

describe("achievements", () => {
  const ctx = (g: number, a: number, extra = {}) => ({ category: "body" as const, assessment: assess(g, a), alive: true, mode: "free" as const, streak: 1, hour: 14, ...extra });
  it("unlocks first + bul", () => {
    const { store, unlocked } = recordAnswer(emptyStore(), ctx(100, 100));
    expect(unlocked.map((u) => u.id).sort()).toEqual(["bul", "first"]);
    expect(store.stats.bul).toBe(1);
    expect(recordAnswer(store, ctx(100, 100)).unlocked).toEqual([]);
  });
  it("wild miss and overconfidence", () => {
    const { unlocked } = recordAnswer(emptyStore(), ctx(5000, 1, { alive: false }));
    expect(unlocked.map((u) => u.id)).toEqual(expect.arrayContaining(["where", "overconfident"]));
  });
  it("does not mutate the input store", () => {
    const s = emptyStore();
    recordAnswer(s, ctx(100, 100));
    expect(s.stats.answered).toBe(0);
  });
  it("daily streak counts consecutive days only once per day", () => {
    let s = emptyStore();
    s = recordDaily(s, "2026-12-01", 300).store;
    s = recordDaily(s, "2026-12-01", 500).store;
    expect(s.stats.daily.played).toBe(1);
    s = recordDaily(s, "2026-12-02", 400).store;
    expect(s.stats.daily.streak).toBe(2);
    s = recordDaily(s, "2026-12-04", 100).store;
    expect(s.stats.daily.streak).toBe(1);
    expect(s.stats.daily.bestStreak).toBe(2);
    expect(s.stats.daily.best).toBe(400);
  });
});
