import { Fragment } from "react";

// A run of numbers and operators: "5,013 ÷ 60 ≈ 84", "(80 + 100) ÷ 2 = 90", "476–1,491".
const MATH_RUN = /[(\d][\d\s.,()+\-−–×÷=≈^/%→]*[\d)%]/g;

/**
 * Hebrew text with embedded arithmetic. In a right-to-left line the browser would reorder
 * "5,013 ÷ 60 ≈ 84" into "84 ≈ 60 ÷ 5,013"; each math run is isolated as left-to-right.
 */
export function MathText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MATH_RUN)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(text.slice(last, i));
    parts.push(
      <bdi key={i} dir="ltr">
        {m[0]}
      </bdi>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <Fragment>{parts}</Fragment>;
}
