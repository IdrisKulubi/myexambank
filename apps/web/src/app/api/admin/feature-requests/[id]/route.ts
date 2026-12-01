import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { featureRequests } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, isUuid, notFound } from "@/lib/http";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  status: z.enum(["new", "planned", "done", "dismissed"]),
});

/** Admin: move a request between new / planned / done / dismissed. */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;

  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound("Request not found");

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error);

  const [row] = await db
    .update(featureRequests)
    .set({ status: parsed.data.status })
    .where(eq(featureRequests.id, id))
    .returning({ id: featureRequests.id, status: featureRequests.status });
  if (!row) return notFound("Request not found");

  return NextResponse.json({ request: row });
}
