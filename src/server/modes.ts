import type { CategoryId } from "@/lib/types";

export const FREE_MODES = {
  free: { tolerance: 10, categories: undefined as CategoryId[] | undefined },
  hardcore: { tolerance: 2, categories: undefined as CategoryId[] | undefined },
  absurd: { tolerance: 10, categories: ["absurd"] as CategoryId[] },
  israel: { tolerance: 10, categories: ["israel"] as CategoryId[] },
} as const;

export type FreeMode = keyof typeof FREE_MODES;
export function isFreeMode(s: unknown): s is FreeMode {
  return typeof s === "string" && s in FREE_MODES;
}
