import { asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { papers, user } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { paperColumns, toPaper } from "@/lib/papers";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
});

/** Admin review queue: uploads by status (oldest pending first), with who uploaded them. */
export async function GET(req: Request) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;

  const parsed = querySchema.safeParse({
    status: new URL(req.url).searchParams.get("status") || undefined,
  });
  if (!parsed.success) return badRequest(parsed.error);
  const { status } = parsed.data;

  const rows = await db
    .select({
      ...paperColumns,
      status: papers.status,
      reviewNote: papers.reviewNote,
      reviewedAt: papers.reviewedAt,
      uploaderName: user.name,
      uploaderEmail: user.email,
    })
    .from(papers)
    .leftJoin(user, eq(user.id, papers.uploadedBy))
    .where(eq(papers.status, status))
    .orderBy(status === "pending" ? asc(papers.createdAt) : desc(papers.reviewedAt))
    .limit(200);

  return NextResponse.json({
    uploads: rows.map((r) => ({
      ...toPaper(r),
      status: r.status,
      reviewNote: r.reviewNote,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      uploader: r.uploaderEmail ? { name: r.uploaderName, email: r.uploaderEmail } : null,
    })),
  });
}
