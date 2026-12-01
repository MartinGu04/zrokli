/**
 * ZROKLI audio engine — original synthesized sound effects and background music (Web Audio API).
 *
 * - No audio files, no network, no third-party music: everything here is synthesized at runtime.
 * - Separate buses and volumes for effects and music, both behind a compressor so nothing gets loud.
 * - The AudioContext is created/resumed only inside a user gesture (autoplay policies, iOS Safari).
 * - Music is a generative loop sequenced on a fixed beat grid (seamless, never "restarts"), with
 *   rotating progressions, motifs and arrangements; it builds tension during a reveal and ducks
 *   under important effects.
 * - Per-sound cooldowns and a voice cap prevent duplicates (e.g. React StrictMode) and pile-ups.
 * - Every public call is wrapped: audio failures never interrupt gameplay.
 */

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let fxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

let fxVolume = 0.8;
let musicVolume = 0.4;
let muted = false;
const fxOn = () => !muted && fxVolume > 0.001;
const musicOn = () => !muted && musicVolume > 0.001;

let voices = 0;
const MAX_VOICES = 40;
const last = new Map<string, number>();

const MUSIC_LEVEL = 0.34; // music bus gain at 100% music volume — deliberately subtle
const FX_LEVEL = 0.75;

// ----------------------------------------------------------------- settings

export interface AudioSettings {
  fx: number; // 0..1
  music: number; // 0..1
  muted: boolean;
}

export function setAudio(s: AudioSettings) {
  fxVolume = clamp01(s.fx);
  musicVolume = clamp01(s.music);
  muted = !!s.muted;
  try {
    if (ctx && fxBus) fxBus.gain.setTargetAtTime(fxOn() ? FX_LEVEL * fxVolume : 0.0001, ctx.currentTime, 0.03);
    if (!fxOn()) stopSweep();
    if (musicOn()) {
      startMusic();
      applyMusicGain(0.15);
    } else stopMusic();
    if (!fxOn() && !musicOn() && ctx?.state === "running") void ctx.suspend();
  } catch {
    /* ignore */
  }
}

/** Back-compat helper used by older call sites/tests: on = default volumes, off = muted. */
export function setSoundEnabled(on: boolean) {
  setAudio({ fx: fxVolume || 0.8, music: musicVolume, muted: !on });
}

export function isSoundEnabled() {
  return fxOn();
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

// ----------------------------------------------------------------- context lifecycle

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
    comp.connect(ctx.destination);
    fxBus = ctx.createGain();
    fxBus.gain.value = fxOn() ? FX_LEVEL * fxVolume : 0.0001;
    fxBus.connect(comp);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.0001;
    musicBus.connect(comp);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
    fxBus = null;
    musicBus = null;
  }
  return ctx;
}

/** Must be called from inside a user gesture handler. Safe to call often. */
export function unlockAudio() {
  if (!fxOn() && !musicOn()) return;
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
    if (musicOn()) startMusic();
  } catch {
    /* ignore */
  }
}

export function audioUnlocked() {
  return !!ctx && ctx.state === "running";
}

let listenersInstalled = false;
/** Installs gesture listeners that (re)unlock audio, and pauses everything in background tabs. */
export function installAudioUnlock() {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;
  const opts = { capture: true, passive: true } as AddEventListenerOptions;
  for (const ev of ["pointerdown", "touchend", "keydown"]) window.addEventListener(ev, unlockAudio, opts);
  document.addEventListener("visibilitychange", () => {
    try {
      if (document.hidden) {
        stopMusic();
        if (ctx?.state === "running") void ctx.suspend();
      } else if (ctx && (fxOn() || musicOn())) {
        void ctx.resume();
        if (musicOn()) startMusic();
      }
    } catch {
      /* ignore */
    }
  });
}

function live(): Ctx | null {
  if (!ctx || ctx.state === "closed") return null;
  if (ctx.state === "suspended") {
    try {
      void ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx;
}

function cool(key: string, ms: number): boolean {
  const t = performance.now();
  const prev = last.get(key) ?? -Infinity;
  if (t - prev < ms) return false;
  last.set(key, t);
  return true;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const vary = (x: number, pct = 0.025) => x * (1 + rnd(-pct, pct));
/** Semitones from A4 → Hz. */
const hz = (semi: number) => 440 * Math.pow(2, semi / 12);
const NOTE = { G3: -14, A3: -12, Bb3: -11, C4: -9, D4: -7, E4: -5, F4: -4, G4: -2, A4: 0, B4: 2, C5: 3, D5: 5, E5: 7, F5: 8, G5: 10, A5: 12, C6: 15, D6: 17, E6: 19, G6: 22 };

// ----------------------------------------------------------------- primitives

type Bus = "fx" | "music";

interface ToneOpts {
  freq: number;
  to?: number;
  type?: OscillatorType;
  at?: number; // seconds from now (fx) — or absolute time when `abs` is set
  abs?: number;
  dur: number;
  gain?: number;
  attack?: number;
  lowpass?: number;
  vibrato?: { rate: number; depth: number };
  curve?: "exp" | "lin";
  bus?: Bus;
}

function busNode(b: Bus): GainNode | null {
  if (b === "music") return musicOn() ? musicBus : null;
  return fxOn() ? fxBus : null;
}

function tone(o: ToneOpts) {
  const c = live();
  const dest = busNode(o.bus ?? "fx");
  if (!c || !dest || voices >= MAX_VOICES) return;
  const t0 = o.abs ?? c.currentTime + (o.at ?? 0);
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
  out.connect(dest);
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

function noise(o: { at?: number; abs?: number; dur: number; gain?: number; from: number; to: number; q?: number; type?: BiquadFilterType; bus?: Bus; sharp?: boolean }) {
  const c = live();
  const dest = busNode(o.bus ?? "fx");
  if (!c || !dest || !noiseBuf || voices >= MAX_VOICES) return;
  const t0 = o.abs ?? c.currentTime + (o.at ?? 0);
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
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.08, t0 + (o.sharp ? 0.002 : o.dur * 0.35));
  g.gain.exponentialRampToValueAtTime(0.0001, t1);
  src.connect(f).connect(g).connect(dest);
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
  for (let i = 0; i < count; i++) tone({ freq: rnd(2400, 4200), at: at + i * rnd(0.045, 0.08), dur: rnd(0.08, 0.14), gain: gain * rnd(0.6, 1) });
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

// ----------------------------------------------------------------- music ducking

let duckUntil = 0;
let duckLevel = 1;

function applyMusicGain(timeConst = 0.08) {
  if (!ctx || !musicBus) return;
  const target = musicOn() ? MUSIC_LEVEL * musicVolume * duckLevel : 0.0001;
  try {
    musicBus.gain.setTargetAtTime(Math.max(0.0001, target), ctx.currentTime, timeConst);
  } catch {
    /* ignore */
  }
}

/** Lower the music under an important effect, then bring it back smoothly. */
function duck(level: number, ms: number) {
  if (!ctx) return;
  const until = performance.now() + ms;
  if (level <= duckLevel || until > duckUntil) {
    duckLevel = Math.min(duckLevel, level);
    duckUntil = Math.max(duckUntil, until);
    applyMusicGain(0.04);
    setTimeout(() => {
      if (performance.now() >= duckUntil - 5) {
        duckLevel = 1;
        applyMusicGain(0.35);
      }
    }, ms);
  }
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

// ----------------------------------------------------------------- music: generative loop

const BPM = 104;
const STEP = 60 / BPM / 4; // 16th note
const LOOKAHEAD = 0.14;

type Chord = { root: number; tones: number[] }; // semitones from A4
const C = (root: number, ...tones: number[]): Chord => ({ root, tones });
/** Four-bar progressions in C major / A minor — bright, a little cheeky. */
const PROGRESSIONS: Chord[][] = [
  [C(NOTE.C4, 0, 4, 7), C(NOTE.A3, 0, 3, 7), C(NOTE.F4 - 12, 0, 4, 7), C(NOTE.G3, 0, 4, 7)],
  [C(NOTE.C4, 0, 4, 7), C(NOTE.G3, 0, 4, 7), C(NOTE.A3, 0, 3, 7), C(NOTE.F4 - 12, 0, 4, 7)],
  [C(NOTE.F4 - 12, 0, 4, 7), C(NOTE.G3, 0, 4, 7), C(NOTE.E4 - 12, 0, 3, 7), C(NOTE.A3, 0, 3, 7)],
  [C(NOTE.C4, 0, 4, 7), C(NOTE.E4 - 12, 0, 3, 7), C(NOTE.F4 - 12, 0, 4, 7), C(NOTE.G3, 0, 4, 10)],
];
/** Pentatonic degrees above C5 for the lead (always consonant over the progressions). */
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
/** Melodic motifs: [step within bar, degree index, length in steps]. Picked per phrase. */
const MOTIFS: [number, number, number][][] = [
  [[0, 4, 2], [3, 3, 1], [4, 2, 2], [6, 4, 2], [10, 5, 2], [12, 4, 3]],
  [[2, 2, 1], [3, 3, 1], [4, 4, 3], [8, 2, 2], [11, 1, 1], [12, 0, 3]],
  [[0, 5, 1], [2, 4, 1], [4, 3, 1], [6, 4, 3], [12, 2, 2], [14, 3, 2]],
  [[0, 0, 1], [1, 2, 1], [2, 4, 1], [3, 5, 2], [8, 7, 2], [10, 5, 1], [12, 4, 4]],
  [[4, 4, 1], [5, 4, 1], [6, 5, 2], [10, 3, 1], [11, 2, 1], [12, 1, 3]],
];
/** Arrangement layers per section: hats, clap, kick, bass, keys, lead. */
type Section = { hats: boolean; clap: boolean; kick: boolean; bass: boolean; keys: boolean; lead: boolean };
const SECTIONS: Section[] = [
  { hats: true, clap: false, kick: true, bass: true, keys: true, lead: false }, // groove
  { hats: true, clap: true, kick: true, bass: true, keys: true, lead: true }, // full
  { hats: true, clap: true, kick: true, bass: true, keys: false, lead: true }, // lead + rhythm
  { hats: false, clap: false, kick: false, bass: true, keys: true, lead: true }, // breakdown
];

let musicTimer: ReturnType<typeof setInterval> | null = null;
let nextTime = 0;
let stepIdx = 0;
let phrase = { prog: PROGRESSIONS[0], motif: MOTIFS[0], section: SECTIONS[0], transpose: 0 };
let phraseCount = 0;
let tension = 0; // 0 = normal; >0 = reveal build-up (seconds since start tracked via tensionStart)
let tensionStart = 0;
let fillPending = false;

function newPhrase() {
  phraseCount++;
  const order = [0, 1, 2, 1, 3, 1]; // groove → full → lead → full → breakdown → full …
  const section = phraseCount <= 1 ? SECTIONS[0] : SECTIONS[order[phraseCount % order.length]];
  phrase = {
    prog: pick(PROGRESSIONS),
    motif: pick(MOTIFS),
    section,
    transpose: phraseCount % 8 >= 6 ? 2 : 0, // occasional lift for freshness
  };
}

function kick(t: number, g = 0.55) {
  tone({ bus: "music", abs: t, freq: 130, to: 42, dur: 0.16, gain: g, attack: 0.002 });
}
function clap(t: number, g = 0.22) {
  noise({ bus: "music", abs: t, dur: 0.1, gain: g, from: 1900, to: 1500, q: 0.9, sharp: true });
}
function hat(t: number, g = 0.07) {
  noise({ bus: "music", abs: t, dur: 0.035, gain: g, from: 9000, to: 8000, q: 0.7, type: "highpass", sharp: true });
}

function scheduleStep(t: number, i: number) {
  const bar = Math.floor(i / 16) % 4;
  const s = i % 16;
  const chord = phrase.prog[bar];
  const root = chord.root + phrase.transpose;
  const sec = phrase.section;

  if (tension > 0) {
    // Reveal build-up: four-on-the-floor, rolling 16th hats getting louder, pedal bass, no melody.
    const k = Math.min(1, (t - tensionStart) / 1.8);
    if (s % 4 === 0) kick(t, 0.5);
    hat(t, 0.04 + 0.08 * k);
    if (s % 2 === 0) tone({ bus: "music", abs: t, freq: hz(phrase.prog[0].root + phrase.transpose - 12), type: "triangle", dur: STEP * 1.6, gain: 0.32, lowpass: 500 });
    if (s % 4 === 2) clap(t, 0.08 + 0.14 * k);
    return;
  }

  if (sec.kick && (s === 0 || s === 8 || (s === 10 && bar === 3))) kick(t);
  if (sec.clap && (s === 4 || s === 12)) clap(t);
  if (sec.hats && s % 2 === 0) hat(t, s % 4 === 2 ? 0.075 : 0.045);
  // bouncy octave bass
  if (sec.bass && [0, 3, 6, 8, 11, 14].includes(s)) {
    const oct = s === 6 || s === 14 ? 0 : -12;
    tone({ bus: "music", abs: t, freq: hz(root + oct), type: "triangle", dur: STEP * 1.8, gain: 0.34, lowpass: 700 });
  }
  // marimba-ish off-beat chords
  if (sec.keys && (s === 2 || s === 6 || s === 10 || s === 14)) {
    for (const tn of chord.tones) {
      tone({ bus: "music", abs: t, freq: hz(root + tn + 12), dur: 0.22, gain: 0.05, attack: 0.003 });
      tone({ bus: "music", abs: t, freq: hz(root + tn + 24), dur: 0.08, gain: 0.012, attack: 0.002 });
    }
  }
  // playful chiptune-whistle lead
  if (sec.lead) {
    for (const [ms, deg, len] of phrase.motif) {
      if (ms !== s) continue;
      // answer the motif a step lower on bars 2 and 4 so phrases breathe
      const d = Math.max(0, deg - (bar % 2 === 1 ? 1 : 0));
      tone({ bus: "music", abs: t, freq: hz(NOTE.C5 + PENTA[d] + phrase.transpose), type: "square", dur: STEP * len * 0.95, gain: 0.032, lowpass: 2400, vibrato: len > 1 ? { rate: 5.5, depth: 5 } : undefined });
    }
  }
  // a little drum fill into the next bar after "next question"
  if (fillPending && s >= 12) {
    clap(t, 0.12 + (s - 12) * 0.03);
    if (s === 15) fillPending = false;
  }
}

function pump() {
  const c = ctx;
  if (!c || !musicOn() || c.state !== "running") return;
  if (nextTime < c.currentTime - 0.25) nextTime = c.currentTime + 0.05; // resync after a stall
  while (nextTime < c.currentTime + LOOKAHEAD) {
    if (stepIdx % 64 === 0) newPhrase();
    scheduleStep(nextTime, stepIdx);
    // light swing for a cheeky feel
    nextTime += STEP * (stepIdx % 2 === 0 ? 1.08 : 0.92);
    stepIdx++;
  }
}

function startMusic() {
  if (musicTimer || !ctx || !musicOn()) return;
  nextTime = ctx.currentTime + 0.1;
  stepIdx = 0;
  phraseCount = 0;
  duckLevel = 1;
  try {
    musicBus!.gain.cancelScheduledValues(ctx.currentTime);
    musicBus!.gain.setValueAtTime(0.0001, ctx.currentTime);
  } catch {
    /* ignore */
  }
  applyMusicGain(1.2); // gentle fade-in
  musicTimer = setInterval(() => {
    try {
      pump();
    } catch {
      /* ignore */
    }
  }, 25);
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  tension = 0;
  if (ctx && musicBus) {
    try {
      musicBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
    } catch {
      /* ignore */
    }
  }
}

let tensionGuard: ReturnType<typeof setTimeout> | null = null;
/** Reveal build-up on/off. Ends automatically if the result never arrives. */
function setTension(on: boolean) {
  if (!ctx) return;
  if (on) {
    tension = 1;
    tensionStart = ctx.currentTime;
    // riser under the build-up
    noise({ bus: "music", dur: 1.9, gain: 0.05, from: 300, to: 4200, q: 2.5 });
    if (tensionGuard) clearTimeout(tensionGuard);
    tensionGuard = setTimeout(() => (tension = 0), 6000);
  } else {
    tension = 0;
    if (tensionGuard) clearTimeout(tensionGuard);
  }
}

// ----------------------------------------------------------------- public effects

export const sfx = {
  /** Confirmation when audio is switched on / volume changed. */
  toggleOn: safe(() => {
    if (!cool("toggle", 150)) return;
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

  /** The moment Enter is pressed. Also starts the music's reveal build-up. */
  submit: safe(() => {
    if (!cool("submit", 120)) return;
    if (Math.random() < 0.5) {
      tone({ freq: vary(950, 0.04), to: 520, type: "triangle", dur: 0.05, gain: 0.11 });
      noise({ dur: 0.03, gain: 0.04, from: 3000, to: 1500, q: 2 });
    } else {
      // v1.0's original "throw" blips, kept as a variation
      tone({ freq: vary(520), type: "triangle", dur: 0.08, gain: 0.07 });
      tone({ freq: vary(780), type: "triangle", at: 0.05, dur: 0.1, gain: 0.06 });
    }
    setTension(true);
  }),

  /** The number flies: airy whoosh, pitch rising. */
  whoosh: safe(() => {
    if (!cool("whoosh", 200)) return;
    noise({ dur: vary(0.28, 0.08), gain: 0.07, from: vary(500), to: vary(2600), q: 1.6 });
    tone({ freq: vary(320), to: vary(640), dur: 0.18, gain: 0.025 });
    duck(0.75, 400);
    if (ctx && tension === 0) setTension(true); // e.g. party mode reveal
  }),

  /** Continuous glide while the marker travels: up for "too high", down for "too low". */
  sweepStart: safe((durationMs: number, direction: number, decades: number) => {
    const c = live();
    if (!c || !fxBus || !fxOn() || !cool("sweep", 150)) return;
    stopSweep();
    const t0 = c.currentTime;
    const dur = durationMs / 1000;
    const span = Math.min(2.2, 0.35 + decades * 0.45);
    const start = vary(392, 0.03);
    const end = direction >= 0 ? start * Math.pow(2, span) : start / Math.pow(2, Math.min(1.6, span));
    const osc = c.createOscillator();
    const N = 32;
    const curve = new Float32Array(N);
    for (let i = 0; i < N; i++) curve[i] = start * Math.pow(end / start, 1 - Math.pow(1 - i / (N - 1), 3));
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
    osc.connect(gain).connect(f).connect(fxBus);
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

  /** Threshold crossed while flying out: ×1.1 (0), ×2 (1), ×10 (2), further decades (3+). */
  cross: safe((level: number) => {
    if (!cool("cross", 55)) return;
    const pitches = [NOTE.E6, NOTE.C6, NOTE.G5, NOTE.E5, NOTE.C5, NOTE.A4, NOTE.G4];
    const p = hz(pitches[Math.min(level, pitches.length - 1)]);
    if (level <= 2) {
      tone({ freq: p, type: "triangle", dur: 0.07, gain: 0.07 });
      tone({ freq: p * 2, dur: 0.05, gain: 0.02 });
    } else {
      tone({ freq: p * 1.25, to: p * 0.8, type: "triangle", dur: 0.09, gain: 0.06, vibrato: { rate: 30, depth: 25 } });
    }
  }),

  /** Verdict on landing. Ends the music's build-up and ducks it under the verdict. */
  result: safe((tier: "bul" | "direct" | "close" | "alive" | "out", alive: boolean, factor: number) => {
    setTension(false);
    if (!cool("result", 300)) return;
    stopSweep();
    if (!alive && factor >= 1000) return duck(0.15, 1800), wild();
    if (!alive) return duck(0.2, 1500), fail();
    if (tier === "bul") return duck(0.12, 2200), bul();
    if (tier === "direct") return duck(0.25, 1300), direct();
    if (tier === "close") return duck(0.45, 700), close();
    return duck(0.6, 500), ok();
  }),

  /** Advancing to the next question: swish + pluck, and a drum fill in the music. */
  next: safe(() => {
    if (!cool("next", 250)) return;
    noise({ dur: 0.12, gain: 0.04, from: 1200, to: 3800, q: 1.4 });
    tone({ freq: vary(hz(pick([NOTE.E6, NOTE.D6, NOTE.G5])), 0.01), type: "triangle", at: 0.05, dur: 0.09, gain: 0.05 });
    fillPending = true;
  }),

  /** New personal best streak. */
  record: safe(() => {
    if (!cool("record", 1500)) return;
    duck(0.15, 1600);
    [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.07, dur: 0.16, gain: 0.08 }));
    [NOTE.C6, NOTE.E6, NOTE.G6].forEach((n) => tone({ freq: hz(n), at: 0.38, dur: 0.6, gain: 0.035 }));
    sparkle(0.4, 5);
  }),

  /** Achievement unlocked: "level up" chime (two variants, one is v1.0's original). */
  achievement: safe(() => {
    if (!cool("achievement", 500)) return;
    duck(0.3, 900);
    if (Math.random() < 0.5) {
      [NOTE.D5, NOTE.G5, NOTE.D6].forEach((n, i) => tone({ freq: hz(n), type: "square", at: i * 0.09, dur: 0.12, gain: 0.035, lowpass: 2500 }));
      tone({ freq: hz(NOTE.G6), at: 0.27, dur: 0.4, gain: 0.04 });
    } else {
      [784, 988, 1319].forEach((f, i) => tone({ freq: f, at: i * 0.06, dur: 0.2, gain: 0.08 }));
    }
    sparkle(0.3, 3, 0.025);
  }),

  /** Score count-up tick. */
  tick: safe((i: number) => {
    if (!cool("tick", 45)) return;
    tone({ freq: 1200 + (i % 8) * 70, type: "triangle", dur: 0.03, gain: 0.03 });
  }),

  /** Daily challenge finished. The jingle follows the score. */
  dailyComplete: safe((score: number) => {
    if (!cool("daily", 2000)) return;
    duck(0.1, 2200);
    if (score >= 300) {
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.G5, NOTE.C6].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.085, dur: 0.15, gain: 0.08 }));
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((n) => tone({ freq: hz(n), at: 0.52, dur: 0.8, gain: 0.03 }));
      sparkle(0.55, 6);
    } else if (score >= 150) {
      [NOTE.G4, NOTE.C5, NOTE.E5, NOTE.G5].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.09, dur: 0.16, gain: 0.08 }));
      tone({ freq: hz(NOTE.C5), at: 0.4, dur: 0.5, gain: 0.04 });
    } else {
      [NOTE.E5, NOTE.D5, NOTE.C5].forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.12, dur: 0.16, gain: 0.07 }));
      tone({ freq: hz(NOTE.G4), to: hz(NOTE.E4), type: "triangle", at: 0.38, dur: 0.35, gain: 0.06, vibrato: { rate: 6, depth: 6 } });
    }
  }),

  /** Friend challenge (or party game) finished. */
  challengeComplete: safe((outcome: "win" | "lose" | "tie" | "done") => {
    if (!cool("challenge", 2000)) return;
    duck(0.1, 2000);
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

// ----------------------------------------------------------------- verdict recipes

function bul() {
  const a = pick([
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6], // v1.0 original arpeggio
    [NOTE.D5, NOTE.G5, NOTE.A5, NOTE.D6],
  ]);
  a.forEach((n, i) => tone({ freq: hz(n), type: "triangle", at: i * 0.065, dur: 0.16, gain: 0.1 }));
  [a[1], a[2], a[3]].forEach((n) => tone({ freq: hz(n + 12), at: 0.27, dur: 0.75, gain: 0.03 }));
  tone({ freq: hz(a[3]) / 2, type: "triangle", at: 0.27, dur: 0.5, gain: 0.05 });
  sparkle(0.3, 7, 0.04);
}

function direct() {
  const base = pick([NOTE.G5, NOTE.A5]);
  tone({ freq: hz(base), type: "triangle", dur: 0.13, gain: 0.1 });
  tone({ freq: hz(base + 7), type: "triangle", at: 0.1, dur: 0.3, gain: 0.09 });
  tone({ freq: hz(base + 19), at: 0.1, dur: 0.35, gain: 0.025 });
  sparkle(0.18, 3, 0.03);
}

function close() {
  const v = pick([
    [NOTE.C5, NOTE.E5],
    [NOTE.D5, NOTE.G5],
    [5, 12], // v1.0 original "good" (≈587 → 880 Hz)
  ]);
  tone({ freq: hz(v[0]), to: hz(v[0]) * 1.02, dur: 0.11, gain: 0.1 });
  tone({ freq: hz(v[1]), type: "triangle", at: 0.09, dur: 0.22, gain: 0.08 });
}

function ok() {
  if (Math.random() < 0.3) {
    tone({ freq: 440, dur: 0.18, gain: 0.08 }); // v1.0 original
    return;
  }
  tone({ freq: vary(620), to: 300, dur: 0.07, gain: 0.09 });
  tone({ freq: vary(hz(pick([NOTE.G4, NOTE.A4])), 0.01), type: "triangle", at: 0.07, dur: 0.18, gain: 0.06 });
}

function fail() {
  if (Math.random() < 0.25) {
    // v1.0 original buzz, slowed into a sad horn
    tone({ freq: 220, to: 196, type: "sawtooth", dur: 0.28, gain: 0.05, lowpass: 900 });
    tone({ freq: 150, to: 110, type: "sawtooth", at: 0.22, dur: 0.6, gain: 0.05, lowpass: 800, vibrato: { rate: 6, depth: 5 } });
    return;
  }
  // "wah-wah-wah-waaah" trombone
  const notes = [NOTE.Bb3, NOTE.A3, NOTE.G3 + 1, NOTE.G3];
  notes.forEach((n, i) => {
    const lastNote = i === notes.length - 1;
    tone({ freq: hz(n) * 1.01, to: hz(n), type: "sawtooth", at: i * 0.2, dur: lastNote ? 0.55 : 0.18, gain: 0.055, lowpass: 900, vibrato: lastNote ? { rate: 6, depth: 6 } : undefined });
  });
}

function wild() {
  // slide whistle all the way down, a cartoon "boing", and a tiny crash
  tone({ freq: vary(1900), to: 180, dur: 0.65, gain: 0.07, vibrato: { rate: 9, depth: 18 } });
  tone({ freq: 170, to: 120, type: "triangle", at: 0.66, dur: 0.32, gain: 0.08, vibrato: { rate: 24, depth: 40 } });
  noise({ at: 0.64, dur: 0.08, gain: 0.05, from: 400, to: 200, q: 3 });
  if (Math.random() < 0.5) tone({ freq: 90, to: 70, type: "square", at: 1.0, dur: 0.18, gain: 0.04, lowpass: 500 }); // honk
}
