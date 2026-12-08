import { and, count, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { featureRequests } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, jsonError } from "@/lib/http";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const MAX_PER_EMAIL_PER_DAY = 5;

const bodySchema = z.object({
  message: z.string().trim().min(1, "Tell us what you'd like to see").max(2000),
  experience: z.string().trim().max(2000).optional().nullable(),
  // Only used when signed out; signed-in students always use their account email.
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254).optional().nullable(),
  // Optional contact number, e.g. "0712 345 678" or "+254712345678".
  phone: z
    .string()
    .trim()
    .max(24)
    .regex(/^\+?[0-9][0-9 ()-]{6,22}$/, "Enter a valid phone number")
    .optional()
    .nullable()
    .or(z.literal("")),
  source: z.enum(["web", "ios", "android"]).default("web"),
  appVersion: z.string().trim().max(40).optional().nullable(),
});

/**
 * Saves a feature request. Open to signed-out visitors too (landing page), so the
 * email is taken from the session when there is one and must be typed otherwise.
 */
export async function POST(req: Request) {
  const session = await getSession(req);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error);
  const input = parsed.data;

  const email = session?.user.email ?? input.email;
  if (!email) return badRequest("Add your email so we can follow up");

  // Light abuse guard for the public endpoint.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [{ n }] = await db
    .select({ n: count() })
    .from(featureRequests)
    .where(and(eq(featureRequests.email, email), gte(featureRequests.createdAt, since)));
  if (n >= MAX_PER_EMAIL_PER_DAY) {
    return jsonError(429, "You've sent a few requests today already. Please try again tomorrow.");
  }

  const [row] = await db
    .insert(featureRequests)
    .values({
      userId: session?.user.id ?? null,
      email,
      name: session?.user.name || null,
      phone: input.phone ? input.phone.replace(/[\s()-]/g, "") : null,
      experience: input.experience || null,
      message: input.message,
      source: input.source,
      appVersion: input.appVersion ?? null,
    })
    .returning({ id: featureRequests.id, createdAt: featureRequests.createdAt });

  return NextResponse.json({ request: row }, { status: 201 });
}
