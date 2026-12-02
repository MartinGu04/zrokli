import type { Metadata } from "next";
import Link from "next/link";
import { allQuestions } from "@/server/bank";
import { CATEGORIES, CATEGORY_IDS } from "@/lib/types";

export const metadata: Metadata = {
  title: "איך משחקים",
  description: "החוקים, הניקוד, ואיך אנחנו בודקים כל מספר במשחק.",
  alternates: { canonical: "/about" },
};

export default function About() {
  const qs = allQuestions();
  const facts = qs.filter((q) => q.kind === "fact").length;
  return (
    <article className="space-y-6 text-[17px] leading-relaxed">
      <section className="rounded-[28px] border border-line bg-card p-6 sm:p-8">
        <h1 className="text-3xl font-black tracking-tight">איך משחקים</h1>
        <ol className="mt-4 list-decimal space-y-2 ps-5 text-ink-2">
          <li>מופיעה שאלה שאין לך מושג מה התשובה עליה. זה בסדר. זו הנקודה.</li>
          <li>זורקים מספר ולוחצים Enter. אפשר לכתוב 2.5 מיליון, <bdi dir="ltr">12k</bdi>, <bdi dir="ltr">3×10^6</bdi> ואפילו 8 מיליארד × 0.3.</li>
          <li>רואים את התשובה, כמה רחוק היית (פי כמה), ואיך הגענו למספר.</li>
          <li>Enter שוב – לשאלה הבאה.</li>
        </ol>
      </section>

      <section className="rounded-[28px] border border-line bg-card p-6 sm:p-8">
        <h2 className="text-2xl font-black">הניקוד</h2>
        <p className="mt-2 text-ink-2">
          הכול כפלי: ניחוש של 50 כשהתשובה 100 רחוק בדיוק כמו ניחוש של 200 – פי 2 בכל כיוון. לכן הפס הוא לוגריתמי: התשובה תמיד באמצע, קטן מדי משמאל, גדול מדי מימין.
        </p>
        <table className="num mt-4 w-full text-sm">
          <thead className="text-ink-3">
            <tr>
              <th className="py-1 text-start font-medium">טווח</th>
              <th className="py-1 text-start font-medium">פסק דין</th>
              <th className="py-1 text-start font-medium">ביומית</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["עד פי 1.02", "בול!", "100", "var(--t-bul)"],
              ["עד פי 1.1", "פגיעה ישירה!", "98–99", "var(--t-direct)"],
              ["עד פי 2", "כמעט בול!", "85–97", "var(--t-close)"],
              ["עד פי 10", "עדיין במשחק!", "50–84", "var(--t-alive)"],
              ["מעל פי 10", "עפת מהמשחק!", "0–49 (0 מפי 100)", "var(--t-out)"],
            ].map(([r, v, p, c]) => (
              <tr key={r} className="border-t border-line">
                <td className="py-2">{r}</td>
                <td className="py-2 font-bold" style={{ color: c }}>
                  {v}
                </td>
                <td className="py-2 text-ink-2">{p}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-4 list-disc space-y-1 ps-5 text-ink-2">
          <li><b className="text-ink">זרוק חופשי</b> – שורדים כל עוד הניחוש בטווח פי 10. כל שאלה נשלפת באקראי מכל המאגר, וככל שהרצף מתארך – הן נהיות קשות יותר. רענון באמצע שאלה מתחיל רצף חדש (השיא נשמר).</li>
          <li><b className="text-ink">ללא רחמים</b> – אותו דבר, אבל רק פי 2.</li>
          <li><b className="text-ink">הזריקה היומית</b> – 5 שאלות זהות לכולם, עד 500 נקודות (100 לכל שאלה, לפי מרחק לוגריתמי). מתחלפת בחצות שעון ישראל.</li>
          <li><b className="text-ink">זרוק על חבר</b> – 5 שאלות, שולחים לינק, החבר מקבל את אותן שאלות. הניקוד מחושב וחתום בשרת.</li>
          <li><b className="text-ink">זרוק במסיבה</b> – כמה שחקנים על מכשיר אחד, מעבירים את הטלפון מיד ליד.</li>
        </ul>
      </section>

      <section id="sources" className="rounded-[28px] border border-line bg-card p-6 sm:p-8">
        <h2 className="text-2xl font-black">מאיפה המספרים?</h2>
        <p className="mt-2 text-ink-2">
          במאגר יש כרגע <b className="num text-ink">{qs.length}</b> שאלות פעילות ({facts} נתונים מתועדים, {qs.length - facts} הערכות מחושבות). לכל שאלה יש מקור, ולכל הערכה יש חישוב והנחות מפורשות – אפשר לראות אותם תחת "איך הגענו למספר הזה?".
        </p>
        <p className="mt-2 text-ink-2">
          שאלה עולה לאוויר רק אחרי בדיקה אוטומטית: הסקריפט מוריד כל מקור ומוודא שהציטוט המספרי שעליו נשענת התשובה באמת מופיע בו. שאלה שהמקור שלה השתנה או לא נמצא – יורדת מהמשחק עד שתיבדק מחדש. נתונים שמשתנים עם הזמן מסומנים בשנת הייחוס.
        </p>
        <p className="mt-2 text-ink-2">
          רוב השאלות הן תרחישים הזויים – כמה שניצלים עד הירח, כמה יונים שוקלות כמו אוטובוס. הנתונים שבבסיס החישוב אמיתיים ומתועדים, וההנחות כתובות בגלוי מתחת לתשובה. התוצאה היא מספר עגול והגיוני, לא אמת מוחלטת. מצאתם טעות?{" "}
          <Link href="/submit" className="underline">
            ספרו לנו
          </Link>
          .
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-1 text-sm text-ink-2 sm:grid-cols-3">
          {CATEGORY_IDS.map((c) => (
            <li key={c}>
              {CATEGORIES[c].emoji} {CATEGORIES[c].name}: <span className="num">{qs.filter((q) => q.category === c).length}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[28px] border border-line bg-card p-6 sm:p-8">
        <h2 className="text-2xl font-black">פרטיות</h2>
        <p className="mt-2 text-ink-2">אין הרשמה, אין עוגיות מעקב ואין טבלאות דירוג מפוברקות. ההתקדמות והסטטיסטיקות שלך נשמרות רק בדפדפן שלך.</p>
      </section>
    </article>
  );
}
