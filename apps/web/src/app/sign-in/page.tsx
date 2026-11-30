import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SignInForm from "@/components/auth/SignInForm";

export const metadata: Metadata = {
  title: "Sign in — MyExamHub",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}) {
  const { redirect, error } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col bg-white font-system">
      {/* Minimal chrome: brand to get back home (wayfinding), nothing competing. */}
      <header className="sticky top-0 z-10 border-b border-black/[0.06] bg-white/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-5">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg text-[17px] font-semibold tracking-[-0.01em] text-[#1d1d1f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            <Image src="/images/logo.png" alt="" width={28} height={28} className="h-7 w-7 rounded-[7px] object-contain" />
            MyExamHub
          </Link>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center px-5 py-12 sm:py-16">
        <SignInForm redirectTo={redirect} initialError={error} />
      </div>
    </main>
  );
}
