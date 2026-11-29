import { toNextJsHandler } from "better-auth/next-js";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { corsPreflight, setCorsHeaders } from "@/lib/web-cors-origins";

const { GET: baseGET, POST: basePOST } = toNextJsHandler(auth);

function applyCors(request: NextRequest, response: Response): NextResponse {
  const headers = new Headers(response.headers);
  setCorsHeaders(headers, request.headers.get("origin"));
  return new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function OPTIONS(request: NextRequest) {
  return corsPreflight(request.headers.get("origin"));
}

export async function GET(request: NextRequest) {
  return applyCors(request, await baseGET(request));
}

export async function POST(request: NextRequest) {
  return applyCors(request, await basePOST(request));
}
