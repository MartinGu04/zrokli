import { afterEach, describe, expect, it, vi } from "vitest";

describe("sound engine safety", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("every sound is a safe no-op without a browser", async () => {
    const { sfx, setSoundEnabled, unlockAudio, installAudioUnlock } = await import("@/components/sound");
    setSoundEnabled(true);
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

  it("never creates an AudioContext while muted, and creates one only on unlock", async () => {
    let created = 0;
    class FakeParam {
      value = 0;
      setValueAtTime() {}
      exponentialRampToValueAtTime() {}
      linearRampToValueAtTime() {}
      setValueCurveAtTime() {}
      cancelScheduledValues() {}
    }
    const node = () => ({ connect: (n: unknown) => n ?? node(), disconnect() {}, gain: new FakeParam(), frequency: new FakeParam(), Q: new FakeParam(), threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam(), type: "", start() {}, stop() {}, buffer: null, loop: false, onended: null });
    class FakeCtx {
      state = "running";
      currentTime = 0;
      sampleRate = 8000;
      destination = node();
      constructor() {
        created++;
      }
      createDynamicsCompressor = node;
      createGain = node;
      createOscillator = node;
      createBiquadFilter = node;
      createBufferSource = node;
      createBuffer = () => ({ getChannelData: () => new Float32Array(8000) });
      resume() {
        return Promise.resolve();
      }
      suspend() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("window", { AudioContext: FakeCtx, addEventListener() {} });
    vi.stubGlobal("document", { addEventListener() {}, hidden: false });
    vi.stubGlobal("performance", { now: () => Date.now() });
    const { sfx, setSoundEnabled, unlockAudio } = await import("@/components/sound");
    setSoundEnabled(false);
    unlockAudio();
    sfx.result("bul", true, 1);
    expect(created).toBe(0);
    setSoundEnabled(true);
    sfx.result("bul", true, 1); // no gesture yet: still nothing
    expect(created).toBe(0);
    unlockAudio();
    unlockAudio();
    expect(created).toBe(1);
    expect(() => sfx.result("out", false, 5000)).not.toThrow();
  });

  it("cooldowns swallow duplicate triggers (e.g. React StrictMode double effects)", async () => {
    let oscillators = 0;
    let now = 1000;
    class P { value = 0; setValueAtTime() {} exponentialRampToValueAtTime() {} linearRampToValueAtTime() {} setValueCurveAtTime() {} cancelScheduledValues() {} }
    const node = (): Record<string, unknown> => ({ connect: (n: unknown) => n ?? node(), disconnect() {}, gain: new P(), frequency: new P(), Q: new P(), threshold: new P(), knee: new P(), ratio: new P(), attack: new P(), release: new P(), start() {}, stop() {} });
    class Ctx {
      state = "running"; currentTime = 0; sampleRate = 8000; destination = node();
      createDynamicsCompressor = node; createGain = node; createBiquadFilter = node; createBufferSource = node;
      createOscillator = () => { oscillators++; return node(); };
      createBuffer = () => ({ getChannelData: () => new Float32Array(8000) });
      resume() { return Promise.resolve(); }
      suspend() { return Promise.resolve(); }
    }
    vi.stubGlobal("window", { AudioContext: Ctx, addEventListener() {} });
    vi.stubGlobal("document", { addEventListener() {}, hidden: false });
    vi.stubGlobal("performance", { now: () => now });
    const { sfx, setSoundEnabled, unlockAudio } = await import("@/components/sound");
    setSoundEnabled(true);
    unlockAudio();
    const base = oscillators;
    sfx.result("close", true, 1.5);
    const one = oscillators - base;
    expect(one).toBeGreaterThan(0);
    sfx.result("close", true, 1.5); // same instant: swallowed
    expect(oscillators - base).toBe(one);
    now += 400;
    sfx.result("close", true, 1.5); // after the cooldown: plays again
    expect(oscillators - base).toBe(one * 2);
  });
});
