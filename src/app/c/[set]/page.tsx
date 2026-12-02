import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChallengeGate } from "@/components/ChallengeGate";
import { decodeSet } from "@/server/bank";
import { readResult } from "@/server/runs";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ set: string }>; searchParams: Promise<{ r?: string }> };

async function load({ params, searchParams }: Props) {
  const { set } = await params;
  const { r } = await searchParams;
  const ids = decodeSet(decodeURIComponent(set));
  if (!ids) return null;
  const res = r ? readResult(r) : null;
  const opponent = res && res.s === ids.join(".") && res.k === "challenge" ? { token: r!, name: res.n, score: res.sc, emoji: res.e, scores: res.p } : undefined;
  return { set: ids.join("."), opponent };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const d = await load(props);
  if (!d) return {};
  const title = d.opponent ? `${d.opponent.name ?? "מישהו"} עשה ${d.opponent.score}/500. תעקוף?` : "זרוק על חבר";
  return { title, description: "אותן 5 שאלות בדיוק. מי שמתקרב יותר – מנצח.", openGraph: { title, description: "אותן 5 שאלות בדיוק. מי שמתקרב יותר – מנצח." }, robots: { index: false } };
}

export default async function Challenge(props: Props) {
  const d = await load(props);
  if (!d) notFound();
  return <ChallengeGate set={d.set} opponent={d.opponent} />;
}
