import { afterEach, describe, expect, it, vi } from "vitest";

class P {
  value = 0;
  setValueAtTime() {}
  exponentialRampToValueAtTime() {}
  linearRampToValueAtTime() {}
  setValueCurveAtTime() {}
  cancelScheduledValues() {}
  setTargetAtTime(v: number) {
    this.value = v;
  }
}
function fakeAudio(counter: { ctx: number; osc: number }) {
  const node = (): Record<string, unknown> => ({ connect: (n: unknown) => n ?? node(), disconnect() {}, gain: new P(), frequency: new P(), Q: new P(), threshold: new P(), knee: new P(), ratio: new P(), attack: new P(), release: new P(), start() {}, stop() {} });
  class Ctx {
    state = "running";
    currentTime = 0;
    sampleRate = 8000;
    destination = node();
    constructor() {
      counter.ctx++;
    }
    createDynamicsCompressor = node;
    createGain = node;
    createBiquadFilter = node;
    createBufferSource = node;
    createOscillator = () => {
      counter.osc++;
      return node();
    };
    createBuffer = () => ({ getChannelData: () => new Float32Array(8000) });
    resume() {
      return Promise.resolve();
    }
    suspend() {
      return Promise.resolve();
    }
  }
  return Ctx;
}

describe("audio engine safety", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.useRealTimers();
  });

  it("every sound is a safe no-op without a browser", async () => {
    const { sfx, setAudio, unlockAudio, installAudioUnlock } = await import("@/components/sound");
    setAudio({ fx: 1, music: 1, muted: false });
    expect(() => {
      unlockAudio();
      installAudioUnlock();
      sfx.submit();
      sfx.whoosh();
      sfx.sweepStart(1000, 1, 3);
      sfx.cross(2);
      sfx.sweepStop();
      for (const t of ["bul", "direct", "close", "alive", "out"] as const) sfx.result(t, t !== "out", t === "out" ? 5000 : 1);
      sfx.next();
      sfx.record();
      sfx.achievement();
      sfx.tick(3);
      sfx.dailyComplete(420);
      sfx.challengeComplete("lose");
      sfx.invalid();
      sfx.chip();
      sfx.toggleOn();
    }).not.toThrow();
  });

  it("creates no AudioContext while muted, and only one inside a gesture", async () => {
    const counter = { ctx: 0, osc: 0 };
    vi.stubGlobal("window", { AudioContext: fakeAudio(counter), addEventListener() {} });
    vi.stubGlobal("document", { addEventListener() {}, hidden: false });
    vi.stubGlobal("performance", { now: () => Date.now() });
    const { sfx, setAudio, unlockAudio } = await import("@/components/sound");
    setAudio({ fx: 0.8, music: 0, muted: true });
    unlockAudio();
    sfx.result("bul", true, 1);
    expect(counter.ctx).toBe(0);
    setAudio({ fx: 0.8, music: 0, muted: false });
    sfx.result("bul", true, 1); // no gesture yet
    expect(counter.ctx).toBe(0);
    unlockAudio();
    unlockAudio();
    expect(counter.ctx).toBe(1);
  });

  it("effects volume 0 silences effects but keeps the context usable", async () => {
    const counter = { ctx: 0, osc: 0 };
    vi.stubGlobal("window", { AudioContext: fakeAudio(counter), addEventListener() {} });
    vi.stubGlobal("document", { addEventListener() {}, hidden: false });
    let now = 1000;
    vi.stubGlobal("performance", { now: () => now });
    const { sfx, setAudio, unlockAudio } = await import("@/components/sound");
    setAudio({ fx: 0.8, music: 0, muted: false });
    unlockAudio();
    setAudio({ fx: 0, music: 0, muted: false });
    const before = counter.osc;
    sfx.result("bul", true, 1);
    expect(counter.osc).toBe(before);
    now += 1000;
    setAudio({ fx: 0.5, music: 0, muted: false });
    sfx.result("bul", true, 1);
    expect(counter.osc).toBeGreaterThan(before);
  });

  it("cooldowns swallow duplicate triggers (e.g. React StrictMode double effects)", async () => {
    const counter = { ctx: 0, osc: 0 };
    let now = 1000;
    vi.stubGlobal("window", { AudioContext: fakeAudio(counter), addEventListener() {} });
    vi.stubGlobal("document", { addEventListener() {}, hidden: false });
    vi.stubGlobal("performance", { now: () => now });
    const { sfx, setAudio, unlockAudio } = await import("@/components/sound");
    setAudio({ fx: 1, music: 0, muted: false });
    unlockAudio();
    const base = counter.osc;
    sfx.result("close", true, 1.5);
    const one = counter.osc - base;
    expect(one).toBeGreaterThan(0);
    sfx.result("close", true, 1.5);
    expect(counter.osc - base).toBe(one);
    now += 400;
    sfx.result("close", true, 1.5);
    expect(counter.osc - base).toBeGreaterThan(one);
  });

  it("music loop schedules notes continuously once unlocked, and stops when muted", async () => {
    vi.useFakeTimers();
    const counter = { ctx: 0, osc: 0 };
    vi.stubGlobal("window", { AudioContext: fakeAudio(counter), addEventListener() {} });
    vi.stubGlobal("document", { addEventListener() {}, hidden: false });
    vi.stubGlobal("performance", { now: () => Date.now() });
    const { setAudio, unlockAudio } = await import("@/components/sound");
    setAudio({ fx: 0, music: 0.5, muted: false });
    unlockAudio();
    vi.advanceTimersByTime(200);
    const scheduled = counter.osc;
    expect(scheduled).toBeGreaterThan(0); // bass/kick/keys within the first lookahead window
    setAudio({ fx: 0, music: 0.5, muted: true });
    const after = counter.osc;
    vi.advanceTimersByTime(500);
    expect(counter.osc).toBe(after);
  });
});
