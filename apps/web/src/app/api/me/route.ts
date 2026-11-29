import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;
  const u = g.session.user;
  return NextResponse.json({
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      image: u.image ?? null,
      role: u.role,
    },
  });
}
