import type { Metadata } from "next";
import Link from "next/link";
import { UploadCloud } from "lucide-react";
import Header from "@/components/Header";
import MyUploads from "@/components/upload/MyUploads";

export const metadata: Metadata = {
  title: "My uploads",
  robots: { index: false, follow: false },
};

export default function MyUploadsPage() {
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="container max-w-3xl px-4 py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
              My uploads
            </h1>
            <p className="mt-2 font-montserrat text-gray-600">Papers you&apos;ve shared and where each one stands.</p>
          </div>
          <Link
            href="/upload"
            className="button inline-flex items-center gap-2 px-4 py-2.5 font-montserrat text-sm font-semibold text-white"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            Upload a paper
          </Link>
        </div>
        <div className="mt-8">
          <MyUploads />
        </div>
      </div>
    </main>
  );
}
