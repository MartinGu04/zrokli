import type { Metadata } from "next";
import { SubmitForm } from "@/components/SubmitForm";

export const metadata: Metadata = { title: "הצע שאלה", description: "יש לך מספר מטורף עם מקור אמין? הצע אותו לזרוקלי.", alternates: { canonical: "/submit" } };

export default function Submit() {
  return (
    <section className="rounded-[28px] border border-line bg-card p-6 sm:p-8">
      <h1 className="text-3xl font-black tracking-tight">הצע שאלה</h1>
      <p className="mt-2 mb-6 text-ink-2">יש לך מספר מטורף שאנשים לא ינחשו? עם מקור אמין? שלח לנו.</p>
      <SubmitForm />
    </section>
  );
}
