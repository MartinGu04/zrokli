"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TIER_LIMITS, type Tier } from "@/lib/scoring";

/**
 * The logarithmic accuracy bar. Always LTR: smaller on the left, larger on the right.
 * The answer sits at the center (×1). Position = log10(guess / answer).
 * The visible range starts at ±1.25 decades (just past ÷10…×10) and expands smoothly
 * while a far-off marker flies out, so every guess stays on screen.
 */

export interface BarMarker {
  key: string;
  log10: number;
  tier: Tier;
  label: string;
  primary?: boolean;
}

const R0 = 1.25;
const PAD = 18;
const TRACK_Y = 50;
const TRACK_H = 12;

const L = {
  bul: Math.log10(TIER_LIMITS.bul),
  direct: Math.log10(TIER_LIMITS.direct),
  close: Math.log10(TIER_LIMITS.close),
  alive: Math.log10(TIER_LIMITS.alive),
};

export const TIER_VAR: Record<Tier, string> = {
  bul: "var(--t-bul)",
  direct: "var(--t-direct)",
  close: "var(--t-close)",
  alive: "var(--t-alive)",
  out: "var(--t-out)",
};

const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
function decadeLabel(n: number): string {
  const sign = n < 0 ? "÷" : "×";
  const a = Math.abs(n);
  if (a <= 3) return sign + Number(Math.pow(10, a)).toLocaleString("en-US");
  return sign + "10" + String(a).split("").map((c) => SUP[c]).join("");
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(340);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(Math.max(120, el.clientWidth));
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function LogBar({
  markers,
  animate = true,
  tolerance = 10,
  delay = 150,
  onLanded,
  ariaLabel,
}: {
  markers: BarMarker[];
  animate?: boolean;
  tolerance?: number;
  delay?: number;
  onLanded?: () => void;
  ariaLabel: string;
}) {
  const [wrapRef, W] = useWidth<HTMLDivElement>();
  const [p, setP] = useState(animate ? 0 : 1);
  const landedRef = useRef(false);
  const maxAbs = Math.max(0, ...markers.map((m) => Math.abs(m.log10)));

  useEffect(() => {
    if (!animate || prefersReducedMotion()) {
      setP(1);
      if (!landedRef.current) {
        landedRef.current = true;
        onLanded?.();
      }
      return;
    }
    const extra = Math.max(0, maxAbs - R0);
    const duration = 950 + Math.min(900, extra * 160);
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      setP(t);
      if (t < 1) raf = requestAnimationFrame(tick);
      else if (!landedRef.current) {
        landedRef.current = true;
        onLanded?.();
      }
    };
    const timer = setTimeout(() => (raf = requestAnimationFrame(tick)), delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, maxAbs]);

  const e = easeOut(p);
  const pos = markers.map((m) => m.log10 * e);
  const R = Math.max(R0, Math.max(0, ...pos.map(Math.abs)) + 0.3);
  const half = W / 2 - PAD;
  const x = (l: number) => W / 2 + (Math.max(-R, Math.min(R, l)) / R) * half;
  const landed = p >= 1;

  const primary = markers.find((m) => m.primary) ?? markers[0];
  const extraRows = Math.min(4, Math.max(0, markers.length - 1));
  const TOP = extraRows * 26;
  const H = 116;

  // zone bands (symmetric)
  const zones: { from: number; to: number; tier: Tier }[] = [
    { from: -R, to: -L.alive, tier: "out" },
    { from: -L.alive, to: -L.close, tier: "alive" },
    { from: -L.close, to: -L.direct, tier: "close" },
    { from: -L.direct, to: -L.bul, tier: "direct" },
    { from: -L.bul, to: L.bul, tier: "bul" },
    { from: L.bul, to: L.direct, tier: "direct" },
    { from: L.direct, to: L.close, tier: "close" },
    { from: L.close, to: L.alive, tier: "alive" },
    { from: L.alive, to: R, tier: "out" },
  ];
  const hitTier = landed ? primary?.tier : undefined;
  const hitSide = primary ? Math.sign(primary.log10) : 0;

  // tick labels with greedy collision avoidance (row 1)
  type Lbl = { x: number; text: string; w: number; tick: boolean };
  const placed: Lbl[] = [{ x: W / 2, text: "", w: 16, tick: false }];
  const est = (s: string) => s.length * 7 + 10;
  const tryPlace = (l: number, text: string) => {
    const lx = x(l);
    const w = est(text);
    if (lx - w / 2 < 0 || lx + w / 2 > W) return;
    if (placed.some((o) => Math.abs(o.x - lx) < (o.w + w) / 2 + 4)) return;
    placed.push({ x: lx, text, w, tick: true });
  };
  tryPlace(-1, "÷10");
  tryPlace(1, "×10");
  for (let n = 2; n <= Math.floor(R); n++) {
    tryPlace(-n, decadeLabel(-n));
    tryPlace(n, decadeLabel(n));
  }
  tryPlace(-L.close, "÷2");
  tryPlace(L.close, "×2");

  const ticks = [-1, 1, -L.close, L.close, -L.direct, L.direct];
  for (let n = 2; n <= Math.floor(R); n++) ticks.push(-n, n);

  const survival = Math.log10(tolerance);
  const near = 30; // leader offset for ×1.1 labels

  return (
    <div ref={wrapRef} dir="ltr" className="relative w-full select-none" role="img" aria-label={ariaLabel}>
      <svg width={W} height={H + TOP} viewBox={`0 ${-TOP} ${W} ${H + TOP}`} className="block overflow-visible">
        {/* track */}
        <rect x={PAD - 6} y={TRACK_Y} width={Math.max(0, W - 2 * PAD + 12)} height={TRACK_H} rx={TRACK_H / 2} fill="var(--card-2)" />
        {zones.map((z, i) => {
          const x1 = x(z.from);
          const x2 = x(z.to);
          if (x2 - x1 <= 0.2) return null;
          const isHit = z.tier === hitTier && (z.tier === "bul" || Math.sign(z.from + z.to) === hitSide || hitSide === 0);
          return (
            <rect
              key={i}
              x={x1}
              y={TRACK_Y + (isHit ? -2 : 0)}
              width={x2 - x1}
              height={TRACK_H + (isHit ? 4 : 0)}
              rx={z.tier === "out" ? TRACK_H / 2 : 2}
              fill={TIER_VAR[z.tier]}
              opacity={isHit ? 1 : z.tier === "out" ? 0.14 : 0.42}
              style={{ transition: "opacity 300ms, y 300ms, height 300ms" }}
            />
          );
        })}
        {/* survival boundary (e.g. hardcore ×2) */}
        {[-survival, survival].map((l) => (
          <line key={l} x1={x(l)} x2={x(l)} y1={TRACK_Y - 5} y2={TRACK_Y + TRACK_H + 5} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="2 2" />
        ))}
        {/* ticks */}
        {ticks.map((l) => (
          <line key={"t" + l} x1={x(l)} x2={x(l)} y1={TRACK_Y + TRACK_H + 2} y2={TRACK_Y + TRACK_H + 7} stroke="var(--ink-3)" strokeWidth={1} />
        ))}
        {placed.filter((lb) => lb.text).map((lb) => (
          <text
            key={lb.text}
            x={lb.x}
            y={TRACK_Y + TRACK_H + 22}
            textAnchor="middle"
            fontSize={12}
            fontWeight={500}
            fill="var(--ink-2)"
            className="num"
          >
            {lb.text}
          </text>
        ))}
        {/* ÷1.1 / ×1.1 with leaders (they sit too close to the center to label in place) */}
        {[-1, 1].map((s) => {
          const tx = x(s * L.direct);
          const lx = W / 2 + s * Math.max(Math.abs(tx - W / 2), near + 8);
          return (
            <g key={"n" + s} opacity={0.85}>
              <path d={`M${tx},${TRACK_Y + TRACK_H + 3} L${tx},${TRACK_Y + TRACK_H + 26} L${lx},${TRACK_Y + TRACK_H + 32}`} fill="none" stroke="var(--ink-3)" strokeWidth={1} />
              <text x={lx + s * 2} y={TRACK_Y + TRACK_H + 36} textAnchor={s < 0 ? "end" : "start"} fontSize={11} fill="var(--ink-3)" className="num">
                {s < 0 ? "÷1.1" : "×1.1"}
              </text>
            </g>
          );
        })}
        {/* direction captions */}
        <text x={PAD - 6} y={H - 4} fontSize={11} fill="var(--ink-3)" textAnchor="start">
          ← קטן מדי
        </text>
        <text x={W - PAD + 6} y={H - 4} fontSize={11} fill="var(--ink-3)" textAnchor="end">
          גדול מדי →
        </text>
        {/* answer marker */}
        <rect x={W / 2 - 1.5} y={TRACK_Y - 6} width={3} height={TRACK_H + 14} rx={1.5} fill="var(--ink)" />
        {/* guess markers: bubbles are laid out in rows above the track to avoid overlaps */}
        {(() => {
          const cy = TRACK_Y + TRACK_H / 2;
          const layout = markers.map((m, i) => {
            const mx = x(pos[i]);
            const bubbleW = Math.max(36, m.label.length * 8 + 16);
            const side = Math.sign(m.log10) || 1;
            const minOff = bubbleW / 2 + 30;
            const off = Math.abs(mx - W / 2) < minOff ? side * minOff : mx - W / 2;
            const bx = Math.max(bubbleW / 2 + 2, Math.min(W - bubbleW / 2 - 2, W / 2 + off));
            return { m, mx, bx, bubbleW, row: 0 };
          });
          const order = [...layout].sort((a, b) => a.bx - b.bx);
          const rowsEnd: number[] = [];
          for (const b of order) {
            let r = rowsEnd.findIndex((end) => b.bx - b.bubbleW / 2 > end + 4);
            if (r === -1) r = rowsEnd.length;
            rowsEnd[r] = b.bx + b.bubbleW / 2;
            b.row = r;
          }
          return layout.map(({ m, mx, bx, bubbleW, row }) => {
            const color = TIER_VAR[m.tier];
            const by = -row * 26;
            return (
              <g key={m.key}>
                {landed && (m.tier === "bul" || m.tier === "direct") && (
                  <circle cx={mx} cy={cy} r={10} fill="none" stroke={color} strokeWidth={2} style={{ transformOrigin: `${mx}px ${cy}px`, animation: "pulse-ring 900ms ease-out 2" }} />
                )}
                <line x1={mx} x2={bx} y1={cy - 9} y2={by + 20} stroke={color} strokeWidth={1.5} opacity={0.7} />
                <rect x={bx - bubbleW / 2} y={by} width={bubbleW} height={22} rx={11} fill={color} />
                <text x={bx} y={by + 15} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--bg)">
                  {m.label}
                </text>
                <circle cx={mx} cy={cy} r={8.5} fill={color} stroke="var(--bg)" strokeWidth={3} />
              </g>
            );
          });
        })()}
        <rect x={W / 2 - 27} y={24} width={54} height={18} rx={9} fill="var(--ink)" />
        <text x={W / 2} y={37} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--bg)">
          התשובה
        </text>
      </svg>
    </div>
  );
}
