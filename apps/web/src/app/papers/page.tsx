import type { Metadata } from "next";
import Header from "@/components/Header";
import PapersBrowser from "@/components/papers/PapersBrowser";
import RequireSession from "@/components/papers/RequireSession";

export const metadata: Metadata = {
  title: "Papers — MyExamBank",
};

export default function PapersPage() {
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="container max-w-4xl px-4 py-8 sm:py-12">
        <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
          Past papers
        </h1>
        <p className="mt-2 font-montserrat text-gray-600">
          Search past exams and CATs by course code or name.
        </p>
        <div className="mt-6">
          <RequireSession>
            <PapersBrowser />
          </RequireSession>
        </div>
      </div>
    </main>
  );
}
