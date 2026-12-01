/**
 * ZROKLI sound engine — original synthesized arcade sounds via the Web Audio API.
 *
 * - No audio files, no network, no background music.
 * - The AudioContext is created/resumed only inside a user gesture (autoplay policies, iOS Safari).
 * - Everything routes through a master gain + compressor so stacked sounds never get loud.
 * - Per-sound cooldowns and a voice cap prevent duplicates (e.g. React StrictMode) and pile-ups.
 * - Small random pitch/timing variations keep repeated sounds from feeling mechanical.
 * - Every public call is wrapped: audio failures never interrupt gameplay.
 */

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = false;
let voices = 0;
const MAX_VOICES = 28;
const last = new Map<string, number>();

// ----------------------------------------------------------------- setup

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (!on) {
    stopSweep();
    try {
      if (ctx && ctx.state === "running") void ctx.suspend();
    } catch {
      /* ignore */
    }
  }
}

export function isSoundEnabled() {
  return enabled;
}

function createCtx(): Ctx | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  try {
    ctx = new C({ latencyHint: "interactive" });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(comp).connect(ctx.destination);
    // 1s of white noise, reused for whooshes and crunches
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
    master = null;
  }
  return ctx;
}

/** Must be called from inside a user gesture handler. Safe to call often. */
export function unlockAudio() {
  if (!enabled) return;
  try {
    const c = createCtx();
    if (!c) return;
    if (c.state !== "running") void c.resume();
    // iOS Safari: playing a silent buffer inside the gesture unlocks output.
    const b = c.createBuffer(1, 1, 22050);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(0);
  } catch {
    /* ignore */
  }
}

let listenersInstalled = false;
/** Installs gesture listeners that (re)unlock audio. Idempotent. */
export function installAudioUnlock() {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;
  const opts = { capture: true, passive: true } as AddEventListenerOptions;
  for (const ev of ["pointerdown", "touchend", "keydown"]) window.addEventListener(ev, unlockAudio, opts);
  document.addEventListener("visibilitychange", () => {
    try {
      if (document.hidden && ctx?.state === "running") void ctx.suspend();
    } catch {
      /* ignore */
    }
  });
}

function ready(): Ctx | null {
  if (!enabled || !ctx || !master) return null;
  if (ctx.state === "suspended") {
    try {
      void ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx.state === "closed" ? null : ctx;
}

function cool(key: string, ms: number): boolean {
  const t = performance.now();
  const prev = last.get(key) ?? -Infinity;
  if (t - prev < ms) return false;
  last.set(key, t);
  return true;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const vary = (x: number, pct = 0.025) => x * (1 + rnd(-pct, pct));
/** Semitones from A4 → Hz. */
const hz = (semi: number) => 440 * Math.pow(2, semi / 12);
const NOTE = { G3: -14, A3: -12, Bb3: -11, C4: -9, E4: -5, G4: -2, A4: 0, C5: 3, D5: 5, E5: 7, G5: 10, A5: 12, C6: 15, D6: 17, E6: 19, G6: 22, C7: 27 };

// ----------------------------------------------------------------- primitives

interface ToneOpts {
  freq: number;
  to?: number; // glide target
  type?: OscillatorType;
  at?: number; // seconds from now
  dur: number;
  gain?: number;
  attack?: number;
  lowpass?: number;
  vibrato?: { rate: number; depth: number };
  curve?: "exp" | "lin";
}

function tone(o: ToneOpts) {
  const c = ready();
  if (!c || !master || voices >= MAX_VOICES) return;
  const t0 = c.currentTime + (o.at ?? 0);
  const t1 = t0 + o.dur;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t0);
  if (o.to) {
    if (o.curve === "lin") osc.frequency.linearRampToValueAtTime(o.to, t1);
    else osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t1);
  }
  const peak = o.gain ?? 0.12;
  const atk = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t1);
  let out: AudioNode = g;
  osc.connect(g);
  if (o.lowpass) {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = o.lowpass;
    g.connect(f);
    out = f;
  }
  if (o.vibrato) {
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = o.vibrato.rate;
    lg.gain.value = o.vibrato.depth;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t1 + 0.05);
  }
  out.connect(master);
  voices++;
  osc.onended = () => {
    voices--;
    try {
      out.disconnect();
    } catch {
      /* ignore */
    }
  };
  osc.start(t0);
  osc.stop(t1 + 0.05);
}

function noise(o: { at?: number; dur: number; gain?: number; from: number; to: number; q?: number; type?: BiquadFilterType }) {
  const c = ready();
  if (!c || !master || !noiseBuf || voices >= MAX_VOICES) return;
  const t0 = c.currentTime + (o.at ?? 0);
  const t1 = t0 + o.dur;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q ?? 1.2;
  f.frequency.setValueAtTime(o.from, t0);
  f.frequency.exponentialRampToValueAtTime(o.to, t1);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.08, t0 + o.dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t1);
  src.connect(f).connect(g).connect(master);
  voices++;
  src.onended = () => {
    voices--;
    try {
      g.disconnect();
    } catch {
      /* ignore */
    }
  };
  src.start(t0, Math.random() * 0.5);
  src.stop(t1 + 0.02);
}

function sparkle(at: number, count: number, gain = 0.035) {
  for (let i = 0; i < count; i++) {
    tone({ freq: rnd(2400, 4200), type: "sine", at: at + i * rnd(0.045, 0.08), dur: rnd(0.08, 0.14), gain: gain * rnd(0.6, 1) });
  }
}

function safe<A extends unknown[]>(fn: (...a: A) => void) {
  return (...a: A) => {
    try {
      fn(...a);
    } catch {
      /* audio must never break the game */
    }
  };
}

// ----------------------------------------------------------------- bar sweep (continuous, stoppable)

let sweep: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;

function stopSweep() {
  if (!sweep || !ctx) return;
  const { osc, lfo, gain } = sweep;
  sweep = null;
  try {
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.stop(t + 0.08);
    lfo.stop(t + 0.08);
  } catch {
    /* ignore */
  }
}

// ----------------------------------------------------------------- public sounds

export const sfx = {
  /** Soft confirmation when sound is switched on. */
  toggleOn: safe(() => {
    tone({ freq: hz(NOTE.E5), type: "triangle", dur: 0.12, gain: 0.09 });
    tone({ freq: hz(NOTE.A5), type: "triangle", at: 0.08, dur: 0.18, gain: 0.09 });
  }),

  /** Tiny tactile click for magnitude chips. */
  chip: safe(() => {
    if (!cool("chip", 40)) return;
    tone({ freq: vary(1800, 0.05), to: 1200, type: "triangle", dur: 0.04, gain: 0.05 });
  }),

  /** Rejected input: a short, friendly "bonk". */
  invalid: safe(() => {
    if (!cool("invalid", 180)) return;
    tone({ freq: 220, to: 150, type: "square", dur: 0.1, gain: 0.05, lowpass: 900 });
    tone({ freq: 196, to: 130, type: "square", at: 0.09, dur: 0.12, gain: 0.04, lowpass: 800 });
  }),

  /** The moment Enter is pressed: a crisp "tock". */
  submit: safe(() => {
    if (!cool("submit", 120)) return;
    tone({ freq: vary(950, 0.04), to: 520, type: "triangle", dur: 0.05, gain: 0.11 });
    noise({ dur: 0.03, gain: 0.04, from: 3000, to: 1500, q: 2 });
  }),

  /** The number flies: airy whoosh, pitch rising. */
  whoosh: safe(() => {
    if (!cool("whoosh", 200)) return;
    noise({ dur: vary(0.28, 0.08), gain: 0.07, from: vary(500), to: vary(2600), q: 1.6 });
    tone({ freq: vary(320), to: vary(640), type: "sine", dur: 0.18, gain: 0.025 });
  }),

  /**
   * Continuous glide while the marker travels. Rises for "too high", falls for "too low",
   * further for wilder guesses. Stops exactly on landing.
   */
  sweepStart: safe((durationMs: number, direction: number, decades: number) => {
    const c = ready();
    if (!c || !master || !cool("sweep", 150)) return;
    stopSweep();
    const t0 = c.currentTime;
    const dur = durationMs / 1000;
    const span = Math.min(2.2, 0.35 + decades * 0.45); // octaves
    const start = vary(392, 0.03);
    const end = direction >= 0 ? start * Math.pow(2, span) : start / Math.pow(2, Math.min(1.6, span));
    const osc = c.createOscillator();
    osc.type = "sine";
    // ease-out curve in log-frequency, matching the marker's easing
    const N = 32;
    const curve = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const e = 1 - Math.pow(1 - i / (N - 1), 3);
      curve[i] = start * Math.pow(end / start, e);
    }
    osc.frequency.setValueCurveAtTime(curve, t0, Math.max(0.05, dur));
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 7;
    lg.gain.value = 5;
    lfo.connect(lg).connect(osc.frequency);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.03, t0 + 0.06);
    gain.gain.setValueAtTime(0.03, t0 + dur * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.012, t0 + dur);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2200;
    osc.connect(gain).connect(f).connect(master);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(t0 + dur + 0.3);
    lfo.stop(t0 + dur + 0.3);
    sweep = { osc, lfo, gain };
    osc.onended = () => {
      try {
        f.disconnect();
      } catch {
        /* ignore */
      }
    };
  }),

  sweepStop: safe(() => stopSweep()),

  /**
   * Marker crossed a threshold while flying out: ×1.1 (0), ×2 (1), ×10 (2), each further decade (3+).
   * Pitches step down as the guess gets worse; far decades get a comic little "boing".
   */
  cross: safe((level: number) => {
    if (!cool("cross", 55)) return;
    const pitches = [NOTE.E6, NOTE.C6, NOTE.G5, NOTE.E5, NOTE.C5, NOTE.A4, NOTE.G4];
    const p = hz(pitches[Math.min(level, pitches.length - 1)]);
    if (level <= 2) {
      tone({ freq: p, type: "triangle", dur: 0.07, gain: 0.07 });
      tone({ freq: p * 2, type: "sine", dur: 0.05, gain: 0.02 });
    } else {
      tone({ freq: p * 1.25, to: p * 0.8, type: "triangle", dur: 0.09, gain: 0.06, vibrato: { rate: 30, depth: 25 } });
    }
  }),

  /** Result on landing. `factor` lets wild misses get their own comedy. */
  result: safe((tier: "bul" | "direct" | "close" | "alive" | "out", alive: boolean, factor: number) => {
    if (!cool("result", 300)) return;
    stopSweep();
    if (!alive && factor >= 1000) return wild();
    if (!alive) return fail();
    if (tier === "bul") return bul();
    if (tier === "direct") return direct();
    if (tier === "close") return close();
    return ok();
  }),

  /** Advancing to the next question: quick swish + pluck. */
  next: safe(() => {
    if (!cool("next", 250)) return;
    noise({ dur: 0.12, gain: 0.04, from: 1200, to: 3800, q: 1.4 });
    tone({ freq: vary(hz(NOTE.E6), 0.01), type: "triangle", at: 0.05, dur: 0.09, gain: 0.05 });
  }),

  /** New personal best streak. */
  record: safe(() => {
    if (!cool("record", 1500)) return;
    [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.07, dur: 0.16, gain: 0.08 }));
    [NOTE.C6, NOTE.E6, NOTE.G6].forEach((n) => tone({ freq: hz(n), type: "sine", at: 0.38, dur: 0.6, gain: 0.035 }));
    sparkle(0.4, 5);
  }),

  /** Achievement unlocked: "level up" chime, distinct from the bullseye fanfare. */
  achievement: safe(() => {
    if (!cool("achievement", 500)) return;
    [NOTE.D5, NOTE.G5, NOTE.D6].forEach((n, i) => tone({ freq: hz(n), type: "square", at: i * 0.09, dur: 0.12, gain: 0.035, lowpass: 2500 }));
    tone({ freq: hz(NOTE.G6), type: "sine", at: 0.27, dur: 0.4, gain: 0.04 });
    sparkle(0.3, 3, 0.025);
  }),

  /** Score count-up tick. */
  tick: safe((i: number) => {
    if (!cool("tick", 45)) return;
    tone({ freq: 1200 + (i % 8) * 70, type: "triangle", dur: 0.03, gain: 0.03 });
  }),

  /** Daily challenge finished. Tone of the jingle follows the score. */
  dailyComplete: safe((score: number) => {
    if (!cool("daily", 2000)) return;
    if (score >= 300) {
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.G5, NOTE.C6].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.085, dur: 0.15, gain: 0.08 }));
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((n) => tone({ freq: hz(n), type: "sine", at: 0.52, dur: 0.8, gain: 0.03 }));
      sparkle(0.55, 6);
    } else if (score >= 150) {
      [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.09, dur: 0.16, gain: 0.08 }));
      tone({ freq: hz(NOTE.C5), type: "sine", at: 0.4, dur: 0.5, gain: 0.04 });
    } else {
      [NOTE.E5, NOTE.D5, NOTE.C5].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.12, dur: 0.16, gain: 0.07 }));
      tone({ freq: hz(NOTE.G4), to: hz(NOTE.E4), type: "triangle", at: 0.38, dur: 0.35, gain: 0.06, vibrato: { rate: 6, depth: 6 } });
    }
  }),

  /** Friend challenge finished. */
  challengeComplete: safe((outcome: "win" | "lose" | "tie" | "done") => {
    if (!cool("challenge", 2000)) return;
    if (outcome === "win") {
      [NOTE.C5, NOTE.C5, NOTE.C5, NOTE.G5].forEach((n, i) => tone({ freq: hz(n), type: "square", at: [0, 0.1, 0.2, 0.34][i], dur: i === 3 ? 0.4 : 0.08, gain: 0.05, lowpass: 2600 }));
      [NOTE.E5, NOTE.G5, NOTE.C6].forEach((n) => tone({ freq: hz(n), type: "triangle", at: 0.34, dur: 0.6, gain: 0.05 }));
      sparkle(0.4, 6);
    } else if (outcome === "lose") {
      tone({ freq: hz(NOTE.G4), to: hz(NOTE.E4), type: "sawtooth", dur: 0.3, gain: 0.05, lowpass: 1100 });
      tone({ freq: hz(NOTE.E4), to: hz(NOTE.C4), type: "sawtooth", at: 0.3, dur: 0.55, gain: 0.05, lowpass: 1000, vibrato: { rate: 5.5, depth: 7 } });
    } else if (outcome === "tie") {
      tone({ freq: hz(NOTE.C5), type: "triangle", dur: 0.18, gain: 0.07 });
      tone({ freq: hz(NOTE.C5), type: "triangle", at: 0.2, dur: 0.25, gain: 0.07 });
    } else {
      [NOTE.E5, NOTE.G5, NOTE.C6].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.08, dur: 0.16, gain: 0.07 }));
    }
  }),
};

// ----------------------------------------------------------------- result recipes

function bul() {
  const arps = [
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6],
    [NOTE.D5, NOTE.G5, NOTE.A5, NOTE.D6],
  ];
  const a = arps[Math.floor(Math.random() * arps.length)];
  a.forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.065, dur: 0.16, gain: 0.1 }));
  [a[1], a[2], a[3]].forEach((n) => tone({ freq: hz(n + 12), type: "sine", at: 0.27, dur: 0.75, gain: 0.03 }));
  tone({ freq: hz(a[3]) / 2, type: "triangle", at: 0.27, dur: 0.5, gain: 0.05 });
  sparkle(0.3, 7, 0.04);
}

function direct() {
  const base = Math.random() < 0.5 ? NOTE.G5 : NOTE.A5;
  tone({ freq: hz(base), type: "triangle", dur: 0.13, gain: 0.1 });
  tone({ freq: hz(base + 7), type: "triangle", at: 0.1, dur: 0.3, gain: 0.09 });
  tone({ freq: hz(base + 19), type: "sine", at: 0.1, dur: 0.35, gain: 0.025 });
  sparkle(0.18, 3, 0.03);
}

function close() {
  const v = Math.random() < 0.5 ? [NOTE.C5, NOTE.E5] : [NOTE.D5, NOTE.G5];
  tone({ freq: hz(v[0]), to: hz(v[0]) * 1.02, type: "sine", dur: 0.11, gain: 0.1 });
  tone({ freq: hz(v[1]), type: "triangle", at: 0.09, dur: 0.22, gain: 0.08 });
}

function ok() {
  // a rounded "pop" + one soft confirm note
  tone({ freq: vary(620), to: 300, type: "sine", dur: 0.07, gain: 0.09 });
  tone({ freq: vary(hz(Math.random() < 0.5 ? NOTE.G4 : NOTE.A4), 0.01), type: "triangle", at: 0.07, dur: 0.18, gain: 0.06 });
}

function fail() {
  // short "wah-wah" trombone, done with a filtered sawtooth
  const notes = [NOTE.Bb3, NOTE.A3, NOTE.G3 + 1, NOTE.G3];
  notes.forEach((n, i) => {
    const last = i === notes.length - 1;
    tone({
      freq: hz(n) * 1.01,
      to: hz(n),
      type: "sawtooth",
      at: i * 0.2,
      dur: last ? 0.55 : 0.18,
      gain: 0.055,
      lowpass: 900,
      vibrato: last ? { rate: 6, depth: 6 } : undefined,
    });
  });
}

function wild() {
  // slide whistle all the way down, then a cartoon "boing"
  tone({ freq: vary(1900), to: 180, type: "sine", dur: 0.65, gain: 0.07, vibrato: { rate: 9, depth: 18 } });
  tone({ freq: 170, to: 120, type: "triangle", at: 0.66, dur: 0.32, gain: 0.08, vibrato: { rate: 24, depth: 40 } });
  noise({ at: 0.64, dur: 0.08, gain: 0.05, from: 400, to: 200, q: 3 });
}
