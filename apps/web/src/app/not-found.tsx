import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="container max-w-2xl px-4 py-20 text-center">
        <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-3 font-montserrat text-gray-600">
          This page or paper doesn&apos;t exist, or it was removed.
        </p>
        <Link
          href="/papers"
          className="button mt-8 inline-flex items-center px-6 py-3 font-montserrat font-semibold text-white"
        >
          Search past papers
        </Link>
      </div>
    </main>
  );
}
