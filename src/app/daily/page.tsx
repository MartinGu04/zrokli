import type { Metadata } from "next";
import { RunPlay } from "@/components/RunPlay";

export const metadata: Metadata = {
  title: "הזריקה היומית",
  description: "חמש שאלות ביום, אותן שאלות לכולם. עד 500 נקודות. מתחלף בחצות.",
  alternates: { canonical: "/daily" },
};

export default function Daily() {
  return <RunPlay kind="daily" />;
}
