import type { Metadata } from "next";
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
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={cn(inter.className, montserrat.className, lato.className)}
      >
        {children}
        <FeatureRequestWidget />
      </body>
    </html>
  );
}
