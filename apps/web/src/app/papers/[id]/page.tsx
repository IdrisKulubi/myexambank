import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import Header from "@/components/Header";
import AppBanner from "@/components/app/AppBanner";
import PaperDetails from "@/components/papers/PaperDetails";
import JsonLd from "@/components/seo/JsonLd";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/http";
import { pageMetadata } from "@/lib/seo";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/site";

const KIND = { exam: "exam", cat: "CAT", other: "paper" } as const;

/** One query per request, shared by generateMetadata and the page. */
const loadPaper = cache(async (id: string) => {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({
      courseCode: papers.courseCode,
      courseName: papers.courseName,
      sitting: papers.sitting,
      year: papers.year,
      kind: papers.kind,
      status: papers.status,
      createdAt: papers.createdAt,
    })
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);
  return row ?? null;
});

type Row = NonNullable<Awaited<ReturnType<typeof loadPaper>>>;

function describe(row: Row) {
  const kind = KIND[row.kind as keyof typeof KIND] ?? "paper";
  const course = [row.courseCode, row.courseName].filter(Boolean).join(" ");
  const when = row.sitting ?? (row.year ? String(row.year) : null);
  return { kind, course, when };
}

// A real title and description per paper, so "BEE 3102 past paper" searches land here.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const row = await loadPaper(id).catch(() => null);
  if (!row) return { title: "Past paper", robots: { index: false, follow: true } };

  const { kind, course, when } = describe(row);
  const meta = pageMetadata({
    title: `${course} past ${kind}${when ? ` ${when}` : ""}`,
    description: `Strathmore University ${course} past ${kind}${when ? ` (${when})` : ""}. Browse every sitting of ${row.courseCode ?? row.courseName} on ${SITE_NAME}, free.`,
    path: `/papers/${id}`,
    type: "article",
    // Pending / rejected uploads are only visible to their uploader and admins.
    noindex: row.status !== "approved",
  });
  return meta;
}

export default async function PaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // A missing paper returns a real 404, not a 200 "not found" page Google would flag as a soft 404.
  // If the lookup itself fails, still render: the client shows its own error state.
  const row = await loadPaper(id).catch(() => undefined);
  if (row === null) notFound();

  const jsonLd =
    row && row.status === "approved"
      ? (() => {
          const { kind, course, when } = describe(row);
          const url = absoluteUrl(`/papers/${id}`);
          return [
            {
              "@context": "https://schema.org",
              "@type": "LearningResource",
              "@id": url,
              url,
              name: `${course} past ${kind}${when ? ` ${when}` : ""}`,
              learningResourceType: kind === "CAT" ? "Continuous assessment test" : "Past exam paper",
              educationalLevel: "University",
              inLanguage: "en",
              isAccessibleForFree: true,
              datePublished: row.createdAt.toISOString(),
              ...(row.year ? { temporalCoverage: String(row.year) } : {}),
              about: {
                "@type": "Course",
                name: row.courseName,
                ...(row.courseCode ? { courseCode: row.courseCode } : {}),
                provider: { "@type": "CollegeOrUniversity", name: "Strathmore University" },
              },
              publisher: { "@id": `${SITE_URL}/#organization` },
              isPartOf: { "@id": `${SITE_URL}/#website` },
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
                { "@type": "ListItem", position: 2, name: "Past papers", item: absoluteUrl("/papers") },
                { "@type": "ListItem", position: 3, name: course, item: url },
              ],
            },
          ];
        })()
      : null;

  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      {jsonLd && <JsonLd data={jsonLd} />}
      <Header />
      <AppBanner paperId={id} />
      <div className="container max-w-4xl px-4 py-8 sm:py-12">
        <PaperDetails id={id} />
      </div>
    </main>
  );
}
