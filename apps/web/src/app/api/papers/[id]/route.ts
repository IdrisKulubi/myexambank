import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid, notFound } from "@/lib/http";
import { paperColumns, toPaper } from "@/lib/papers";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound("Paper not found");

  const [row] = await db
    .select(paperColumns)
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);
  if (!row) return notFound("Paper not found");

  return NextResponse.json({ paper: toPaper(row) });
}
