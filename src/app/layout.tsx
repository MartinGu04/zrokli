import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/Shell";
import { SITE, siteUrl } from "@/lib/copy";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE.name} – ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: ["משחק", "ניחושים", "הערכה", "מספרים", "טריוויה", "משחק יומי", "זרוקלי", "ZROKLI", "Fermi"],
  openGraph: {
    type: "website",
    locale: "he_IL",
    siteName: SITE.name,
    title: `${SITE.name} – ${SITE.tagline}`,
    description: SITE.description,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: `${SITE.name} – ${SITE.tagline}`, description: SITE.description },
  alternates: { canonical: "/" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0e14" },
    { media: "(prefers-color-scheme: light)", color: "#0b0e14" },
  ],
};

// Applies the saved theme before paint (no flash).
const themeScript = `try{var s=JSON.parse(localStorage.getItem("zrokli:v1")||"{}");document.documentElement.dataset.theme=(s.settings&&s.settings.theme==="light")?"light":"dark"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
