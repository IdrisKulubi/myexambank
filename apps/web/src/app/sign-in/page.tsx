import type { Metadata } from "next";
import Link from "next/link";
import BrandMark from "@/components/common/BrandMark";
import SignInForm from "@/components/auth/SignInForm";
import { isReviewerLoginEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to MyExamHub with Google or Apple to open Strathmore past papers.",
  alternates: { canonical: "/sign-in" },
  // ?redirect= variants would otherwise each be crawled as a separate thin page.
  robots: { index: false, follow: true },
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}) {
  const { redirect, error } = await searchParams;
  // Read on every request so the admin switch takes effect immediately.
  const reviewerLogin = await isReviewerLoginEnabled();
  return (
    <main className="flex min-h-dvh flex-col bg-white font-system">
      {/* Minimal chrome: brand to get back home (wayfinding), nothing competing. */}
      <header className="sticky top-0 z-10 border-b border-black/[0.06] bg-white/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="flex h-14 w-full items-center px-5 sm:px-6 lg:px-10">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg text-[17px] font-semibold tracking-[-0.01em] text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            <BrandMark className="h-7 w-7" />
            MyExamHub
          </Link>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center px-5 py-12 sm:py-16">
        <SignInForm redirectTo={redirect} initialError={error} reviewerLogin={reviewerLogin} />
      </div>
    </main>
  );
}
