import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import Header from "@/components/Header";
import AppBanner from "@/components/app/AppBanner";
import PaperDetails from "@/components/papers/PaperDetails";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/http";

const KIND = { exam: "exam", cat: "CAT", other: "paper" } as const;

// A real title and description per paper, so "BEE 3102 past paper" searches land here.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const fallback: Metadata = { title: "Past paper — MyExamHub" };
  if (!isUuid(id)) return fallback;

  const [row] = await db
    .select({
      courseCode: papers.courseCode,
      courseName: papers.courseName,
      sitting: papers.sitting,
      kind: papers.kind,
    })
    .from(papers)
    .where(and(eq(papers.id, id), eq(papers.status, "approved")))
    .limit(1)
    .catch(() => []);
  if (!row) return fallback;

  const kind = KIND[(row.kind as keyof typeof KIND) ?? "exam"] ?? "paper";
  const course = [row.courseCode, row.courseName].filter(Boolean).join(" ");
  const when = row.sitting ? ` (${row.sitting})` : "";
  return {
    title: `${course} past ${kind}${when} — MyExamHub`,
    description: `Strathmore ${course} past ${kind}${when}. Find every sitting of ${row.courseCode ?? row.courseName} on MyExamHub, free.`,
  };
}

export default async function PaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <Header />
      <AppBanner paperId={id} />
      <div className="container max-w-4xl px-4 py-8 sm:py-12">
        <PaperDetails id={id} />
      </div>
    </main>
  );
}
