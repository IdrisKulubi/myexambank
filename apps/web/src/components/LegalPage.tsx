import Link from "next/link";
import { LEGAL_LAST_UPDATED } from "@/lib/site";

/** Plain, readable layout shared by /privacy and /terms (also opened from the app). */
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <Link href="/" className="text-sm font-medium text-[#0D87E1] hover:underline">
          ← MyExamHub
        </Link>
        <h1 className="mt-6 font-montserrat text-3xl font-bold text-gray-900">{title}</h1>
        <p className="mt-2 text-sm text-gray-500">Last updated {LEGAL_LAST_UPDATED}</p>
        <div className="legal-body mt-8 space-y-4 text-base leading-7 text-gray-700 [&_h2]:mt-10 [&_h2]:font-montserrat [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-gray-900 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_a]:text-[#0D87E1] [&_a]:underline">
          {children}
        </div>
      </div>
    </main>
  );
}
