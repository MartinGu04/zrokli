import type { Metadata } from "next";
import { ChallengeGate } from "@/components/ChallengeGate";

export const metadata: Metadata = {
  title: "זרוק על חבר",
  description: "5 שאלות, אותן שאלות לשניכם. מי שמתקרב יותר – מנצח. בלי הרשמה.",
  alternates: { canonical: "/friend" },
};

export default function Friend() {
  return <ChallengeGate />;
}
