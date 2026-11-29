import type { Metadata } from "next";
import Header from "@/components/Header";
import PaperDetails from "@/components/papers/PaperDetails";
import RequireSession from "@/components/papers/RequireSession";

export const metadata: Metadata = {
  title: "Paper — MyExamBank",
};

export default async function PaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <div className="container max-w-4xl px-4 py-8 sm:py-12">
        <RequireSession>
          <PaperDetails id={id} />
        </RequireSession>
      </div>
    </main>
  );
}
