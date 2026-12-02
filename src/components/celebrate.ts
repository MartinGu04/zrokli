/** Confetti for exceptional guesses. Lazy-loaded; skipped under reduced motion. */
export async function celebrate(level: "bul" | "direct") {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const confetti = (await import("canvas-confetti")).default;
  const colors = ["#c8ff2e", "#74f0a0", "#4cc9f0", "#ffffff"];
  if (level === "bul") {
    confetti({ particleCount: 140, spread: 90, startVelocity: 45, origin: { y: 0.55 }, colors, disableForReducedMotion: true });
    setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors, disableForReducedMotion: true }), 180);
    setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors, disableForReducedMotion: true }), 300);
  } else {
    confetti({ particleCount: 60, spread: 60, startVelocity: 35, origin: { y: 0.6 }, colors, disableForReducedMotion: true });
  }
}
