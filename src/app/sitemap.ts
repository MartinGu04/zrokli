import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/copy";
import { allQuestions } from "@/server/bank";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const now = new Date();
  const pages = ["", "/daily", "/friend", "/play/hardcore", "/play/absurd", "/play/israel", "/party", "/about", "/submit"].map((p) => ({
    url: base + p,
    lastModified: now,
    changeFrequency: (p === "/daily" ? "daily" : "weekly") as "daily" | "weekly",
    priority: p === "" ? 1 : p === "/daily" ? 0.9 : 0.6,
  }));
  const questions = allQuestions().map((q) => ({ url: `${base}/q/${q.id}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.4 }));
  return [...pages, ...questions];
}
