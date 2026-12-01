/** Synthesized sound effects (no audio files). Muted unless the player turns sound on. */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  ctx ??= new C();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.12) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export type Sfx = "throw" | "bul" | "good" | "ok" | "out" | "unlock";

export function play(sfx: Sfx, enabled: boolean) {
  if (!enabled) return;
  switch (sfx) {
    case "throw":
      tone(520, 0, 0.08, "triangle", 0.06);
      tone(780, 0.05, 0.1, "triangle", 0.05);
      break;
    case "bul":
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.35, "triangle", 0.1));
      break;
    case "good":
      tone(587, 0, 0.18, "triangle");
      tone(880, 0.1, 0.25, "triangle");
      break;
    case "ok":
      tone(440, 0, 0.18, "sine", 0.08);
      break;
    case "out":
      tone(220, 0, 0.25, "sawtooth", 0.05);
      tone(150, 0.15, 0.4, "sawtooth", 0.05);
      break;
    case "unlock":
      [784, 988, 1319].forEach((f, i) => tone(f, i * 0.06, 0.2, "sine", 0.08));
      break;
  }
}
