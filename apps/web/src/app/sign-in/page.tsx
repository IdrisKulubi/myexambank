import type { Metadata } from "next";
import Header from "@/components/Header";
import SignInForm from "@/components/auth/SignInForm";

export const metadata: Metadata = {
  title: "Sign in — MyExamBank",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="flex justify-center px-4 py-12 sm:py-20">
        <SignInForm initialMode={mode === "sign-up" ? "sign-up" : "sign-in"} />
      </div>
    </main>
  );
}
