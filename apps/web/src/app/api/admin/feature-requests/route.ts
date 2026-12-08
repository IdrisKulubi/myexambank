import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { featureRequests } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(["new", "planned", "done", "dismissed", "all"]).default("new"),
});

/** Admin: what students are asking for, newest first. */
export async function GET(req: Request) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;

  const parsed = querySchema.safeParse({
    status: new URL(req.url).searchParams.get("status") || undefined,
  });
  if (!parsed.success) return badRequest(parsed.error);
  const { status } = parsed.data;

  const rows = await db
    .select()
    .from(featureRequests)
    .where(status === "all" ? undefined : eq(featureRequests.status, status))
    .orderBy(desc(featureRequests.createdAt))
    .limit(300);

  return NextResponse.json({
    requests: rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      phone: r.phone,
      experience: r.experience,
      message: r.message,
      status: r.status,
      source: r.source,
      appVersion: r.appVersion,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}
