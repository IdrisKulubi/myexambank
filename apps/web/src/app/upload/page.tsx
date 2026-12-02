import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import UploadForm from "@/components/upload/UploadForm";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Upload a Strathmore past paper",
  description: "Share a Strathmore past exam or CAT with other students. Uploads are checked before they appear in search.",
  path: "/upload",
});

export default function UploadPage() {
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="container max-w-3xl px-4 py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-montserrat text-3xl font-semibold tracking-tight text-black sm:text-4xl">
              Upload a paper
            </h1>
            <p className="mt-2 font-montserrat text-gray-600">
              Have an exam or CAT that isn&apos;t on MyExamHub? Share it with your course.
            </p>
          </div>
          <Link href="/uploads" className="text-sm font-semibold text-primary hover:underline">
            My uploads
          </Link>
        </div>
        <div className="mt-8">
          <UploadForm />
        </div>
      </div>
    </main>
  );
}
