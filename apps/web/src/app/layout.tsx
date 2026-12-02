import type { Metadata } from "next";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { Inter, Montserrat, Lato } from "next/font/google";
import FeatureRequestWidget from "@/components/feedback/FeatureRequestWidget";
import { cn } from "@/lib/utils";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });
const montserrat = Montserrat({ subsets: ["latin"] });
const lato = Lato({ weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MyExamHub — Strathmore past papers",
  description:
    "Every Strathmore past paper, searchable. Find past exams and CATs by course code or name and open the PDF instantly.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the dark class before first paint, so the page never flashes light. */}
        <Script id="theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
      </head>
      <body
        className={cn(inter.className, montserrat.className, lato.className)}
      >
        {children}
        <FeatureRequestWidget />
        <Analytics />
      </body>
    </html>
  );
}
