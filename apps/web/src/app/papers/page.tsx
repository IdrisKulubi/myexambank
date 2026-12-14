import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import AppBanner from "@/components/app/AppBanner";
import PapersBrowser, { type BrowserInitial } from "@/components/papers/PapersBrowser";
import { pageMetadata } from "@/lib/seo";
import { isSort } from "@/lib/paper-sort";

// Filtered views (?q=, ?year=…) all point their canonical at /papers.
export const metadata: Metadata = pageMetadata({
  title: "Strathmore past papers: exams and CATs by course",
  description:
    "Search every Strathmore University past exam and CAT by course code or name, then pick a year. Free to browse; sign in to open the PDF.",
  path: "/papers",
});

type SearchParams = Record<string, string | string[] | undefined>;

/** Reads ?q=&kind=&year=&prefix=&sort= so shared or reloaded filter links open as they were. */
function initialFrom(sp: SearchParams): BrowserInitial {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v.trim() : undefined;
  };
  const kind = one("kind");
  const year = Number(one("year"));
  const prefix = one("prefix");
  const sort = one("sort");
  return {
    q: one("q") || undefined,
    kind: kind === "exam" || kind === "cat" || kind === "other" ? kind : undefined,
    year: Number.isInteger(year) && year > 1900 && year < 2100 ? year : undefined,
    prefix: prefix && /^[A-Za-z]{1,10}$/.test(prefix) ? prefix.toUpperCase() : undefined,
    sort: isSort(sort) ? sort : undefined,
  };
}

export default async function PapersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const initial = initialFrom(await searchParams);
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <AppBanner />
      <div className="container max-w-4xl px-4 py-8 sm:py-12">
        <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
          Strathmore past papers
        </h1>
        <p className="mt-2 font-montserrat text-gray-600">
          Search by course code or name, or pick a subject and year.{" "}
          <Link href="/upload" className="font-semibold text-primary hover:underline">
            Have one that isn&apos;t here? Upload it
          </Link>
        </p>
        <div className="mt-6">
          <PapersBrowser initial={initial} />
        </div>
      </div>
    </main>
  );
}
