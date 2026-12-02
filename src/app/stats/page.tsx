import type { Metadata } from "next";
import { StatsView } from "@/components/StatsView";

export const metadata: Metadata = { title: "סטטיסטיקות והישגים", robots: { index: false } };

export default function Stats() {
  return <StatsView />;
}
