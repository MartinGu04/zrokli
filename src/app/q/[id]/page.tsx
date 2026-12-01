import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FreePlay } from "@/components/FreePlay";
import { getQuestion, toPublic } from "@/server/bank";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const q = getQuestion(id);
  if (!q) return {};
  return {
    title: q.question,
    description: "יש לך מושג? זרוק מספר ותראה כמה רחוק היית.",
    openGraph: { title: q.question, description: "יש לך מושג? זרוק מספר ותראה כמה רחוק היית." },
    alternates: { canonical: `/q/${q.id}` },
  };
}

export default async function SharedQuestion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = getQuestion(id);
  if (!q) notFound();
  return <FreePlay key={q.id} mode="free" first={toPublic(q)} />;
}
