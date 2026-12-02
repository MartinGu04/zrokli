import type { Metadata } from "next";
import { PartyPlay } from "@/components/PartyPlay";

export const metadata: Metadata = { title: "זרוק במסיבה", description: "כמה שחקנים, טלפון אחד. כל אחד זורק בסתר, חושפים ביחד.", alternates: { canonical: "/party" } };

export default function Party() {
  return <PartyPlay />;
}
