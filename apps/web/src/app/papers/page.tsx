import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import AppBanner from "@/components/app/AppBanner";
import PapersBrowser from "@/components/papers/PapersBrowser";

export const metadata: Metadata = {
  title: "Strathmore past papers — MyExamHub",
  description:
    "Search every Strathmore past exam and CAT by course code or name. Free to browse; sign in to open the PDF.",
};

export default function PapersPage() {
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <AppBanner />
      <div className="container max-w-4xl px-4 py-8 sm:py-12">
        <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
          Past papers
        </h1>
        <p className="mt-2 font-montserrat text-gray-600">
          Search past exams and CATs by course code or name.{" "}
          <Link href="/upload" className="font-semibold text-primary hover:underline">
            Have one that isn&apos;t here? Upload it
          </Link>
        </p>
        <div className="mt-6">
          <PapersBrowser />
        </div>
      </div>
    </main>
  );
}
