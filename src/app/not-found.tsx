import Link from "next/link";

export default function NotFound() {
  return (
    <section className="rounded-[28px] border border-line bg-card p-8 text-center">
      <p className="num text-6xl font-black">404</p>
      <p className="mt-2 text-xl font-bold">זרקת לכיוון לא קיים.</p>
      <p className="mt-1 text-ink-2">פי אינסוף מהדף הנכון.</p>
      <Link href="/" className="mt-5 inline-block rounded-xl bg-lime px-5 py-2.5 font-bold text-lime-ink">
        חזרה למשחק
      </Link>
    </section>
  );
}
