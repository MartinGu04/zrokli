import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FREE_MODE_INFO, FreePlay } from "@/components/FreePlay";

const MODES = ["hardcore", "absurd", "israel"] as const;
type M = (typeof MODES)[number];

export function generateStaticParams() {
  return MODES.map((mode) => ({ mode }));
}

export async function generateMetadata({ params }: { params: Promise<{ mode: string }> }): Promise<Metadata> {
  const { mode } = await params;
  if (!MODES.includes(mode as M)) return {};
  const info = FREE_MODE_INFO[mode as M];
  return { title: info.name, description: `${info.name}: ${info.blurb}`, alternates: { canonical: `/play/${mode}` } };
}

export default async function PlayMode({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (!MODES.includes(mode as M)) notFound();
  return <FreePlay key={mode} mode={mode as M} />;
}
