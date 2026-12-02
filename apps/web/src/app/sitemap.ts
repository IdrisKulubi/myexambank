import type { MetadataRoute } from "next";
import { desc } from "drizzle-orm";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isPublished } from "@/lib/papers";
import { LEGAL_LAST_UPDATED, absoluteUrl } from "@/lib/site";

// Rebuilt at most once an hour, so newly approved papers show up without a deploy.
export const revalidate = 3600;

/** Google reads at most 50,000 URLs per sitemap file. */
const MAX_PAPERS = 49_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const legal = new Date(LEGAL_LAST_UPDATED);
  const legalUpdated = Number.isNaN(legal.getTime()) ? undefined : legal;

  const rows = await db
    .select({ id: papers.id, createdAt: papers.createdAt })
    .from(papers)
    .where(isPublished)
    .orderBy(desc(papers.createdAt))
    .limit(MAX_PAPERS)
    .catch((err) => {
      console.error("sitemap: could not load papers", err);
      return [] as { id: string; createdAt: Date }[];
    });

  const newest = rows[0]?.createdAt ?? new Date();

  return [
    { url: absoluteUrl("/"), lastModified: newest, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/papers"), lastModified: newest, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/upload"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/support"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/privacy"), lastModified: legalUpdated, changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/terms"), lastModified: legalUpdated, changeFrequency: "yearly", priority: 0.2 },
    ...rows.map((r) => ({
      url: absoluteUrl(`/papers/${r.id}`),
      lastModified: r.createdAt,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
