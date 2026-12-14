import { API_URL, authClient, signOut } from "./auth-client";
import { setOnline } from "./connectivity";
import { clearQueryCache } from "./offline-cache";
import type { Me, MyUpload, Paper, PaperKind, PaperStatus } from "./types";

/** Non-2xx response from our API. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** fetch itself failed (offline, DNS, wrong LAN IP, timeout). Never signs the user out. */
export class NetworkError extends Error {
  constructor(message = "Network request failed") {
    super(message);
    this.name = "NetworkError";
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

/** Better Auth signs its cookie as "<db token>.<signature>"; the Bearer fallback wants the raw DB token. */
function normalizeSessionToken(token: string | null | undefined): string | null {
  if (!token) return null;
  let raw = token;
  try {
    raw = decodeURIComponent(token);
  } catch {
    // not URI-encoded
  }
  return raw.split(".")[0] || null;
}

/**
 * Reads the session token from the cookie jar that @better-auth/expo keeps in
 * SecureStore (key `myexambank_cookie`). In @better-auth/expo 1.7.x
 * `authClient.getCookie()` is async and returns a Cookie header string such as
 * "better-auth.session_token=<token>.<sig>; ..." with expired cookies dropped
 * ("" when signed out).
 */
export async function getSessionToken(): Promise<string | null> {
  const header = await authClient.getCookie();
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (!name.endsWith("session_token")) continue;
    const token = normalizeSessionToken(part.slice(eq + 1).trim());
    if (token) return token;
  }
  return null;
}

let signingOut = false;
async function handleUnauthorized() {
  if (signingOut) return;
  signingOut = true;
  try {
    // Clears the local cookie/session cache; useSession() then re-renders and the
    // (app) layout redirects to /sign-in.
    await signOut();
    clearQueryCache();
  } catch {
    // Already invalid / offline — the local store is cleared either way.
  } finally {
    signingOut = false;
  }
}

type ApiInit = Omit<RequestInit, "body"> & { body?: unknown; timeoutMs?: number };

export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { body, headers, timeoutMs = 20_000, ...rest } = init;
  const finalHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(headers as Record<string, string> | undefined),
  };
  if (body !== undefined) finalHeaders["Content-Type"] = "application/json";

  const token = await getSessionToken();
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  // Only reads are retried automatically; a repeated POST/PUT/DELETE could double-apply.
  const method = (rest.method ?? "GET").toUpperCase();
  const maxRetries = method === "GET" ? 2 : 0;

  let res: Response | undefined;
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      res = await fetch(`${API_URL}${path}`, {
        ...rest,
        headers: finalHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: rest.signal ?? controller.signal,
      });
      break;
    } catch (e) {
      const userAborted = !!rest.signal?.aborted;
      if (attempt < maxRetries && !userAborted) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
        continue;
      }
      setOnline(false);
      throw new NetworkError(
        (e as Error)?.name === "AbortError"
          ? "Request timed out"
          : e instanceof Error
            ? e.message
            : "Network request failed",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  setOnline(true); // any HTTP response means the network works
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (res.ok) return parsed as T;

  if (res.status === 401) void handleUnauthorized();

  const message =
    parsed && typeof parsed === "object" && "error" in parsed
      ? String((parsed as { error: unknown }).error)
      : `Request failed with status ${res.status}`;
  throw new ApiError(res.status, message, parsed);
}

function qs(params: Record<string, string | number | null | undefined>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

// ---- Contract endpoints (docs/MIGRATION.md) ----

export async function getMe(): Promise<Me> {
  const { user } = await apiFetch<{ user: Me }>("/api/me");
  return user;
}

export type ProblemCategory =
  | "wrong_paper"
  | "unreadable"
  | "duplicate"
  | "inappropriate"
  | "app_bug"
  | "other";

export type ProblemReportInput = {
  category: ProblemCategory;
  message: string;
  paperRef?: string | null;
  paperId?: string | null;
  appVersion?: string | null;
  platform?: string | null;
};

/** Saves a problem report (POST /api/reports). */
export function reportProblem(input: ProblemReportInput) {
  return apiFetch<{ report: { id: string; createdAt: string } }>("/api/reports", {
    method: "POST",
    body: input,
  });
}

export type FeatureRequestInput = {
  message: string;
  experience?: string | null;
  /** Optional, so the team can call or WhatsApp to clarify. */
  phone?: string | null;
  source: "ios" | "android";
  appVersion?: string | null;
};

/** Saves a feature request (POST /api/feature-requests). The email comes from the session. */
export function submitFeatureRequest(input: FeatureRequestInput) {
  return apiFetch<{ request: { id: string; createdAt: string } }>("/api/feature-requests", {
    method: "POST",
    body: input,
  });
}

/** Permanently deletes the signed-in user's account. Sign out locally afterwards. */
export function deleteAccount() {
  return apiFetch<{ deleted: true }>("/api/me", { method: "DELETE" });
}

export function listPapers(cursor?: string | null, limit = 30) {
  return apiFetch<{ papers: Paper[]; nextCursor: string | null }>(
    `/api/papers${qs({ cursor, limit })}`,
  );
}

/** Result order; left out = best match when searching, newest otherwise. */
export type PaperSort = "newest" | "oldest" | "added" | "az";

export type PaperFilters = {
  prefix?: string;
  year?: number;
  kind?: PaperKind;
  sort?: PaperSort;
};

export type SearchParams = PaperFilters & {
  q?: string;
  limit?: number;
};

export type FacetCount<T> = { value: T; count: number };
export type SearchFacets = {
  kind: FacetCount<PaperKind>[];
  year: FacetCount<number>[];
  prefix: FacetCount<string>[];
};

export async function searchPapers({ q, prefix, year, kind, sort, limit }: SearchParams) {
  const { papers } = await apiFetch<{ papers: Paper[] }>(
    `/api/papers/search${qs({ q, prefix, year, kind, sort, limit })}`,
  );
  return papers;
}

/** Search (q optional) plus counts per type, year and programme for the filter chips. */
export function searchWithFacets({ q, prefix, year, kind, sort, limit }: SearchParams) {
  return apiFetch<{ papers: Paper[]; facets: SearchFacets }>(
    `/api/papers/search${qs({ q, prefix, year, kind, sort, limit, facets: 1 })}`,
  );
}

export async function papersByCourse(code: string) {
  const { papers } = await apiFetch<{ papers: Paper[] }>(
    `/api/papers/by-course${qs({ code })}`,
  );
  return papers;
}

export async function getPaper(id: string) {
  const { paper } = await apiFetch<{ paper: Paper }>(`/api/papers/${encodeURIComponent(id)}`);
  return paper;
}

export function getDownloadUrl(id: string) {
  return apiFetch<{ url: string; expiresIn: number }>(
    `/api/papers/${encodeURIComponent(id)}/download`,
    { method: "POST" },
  );
}

/** The signed-in student's saved papers, newest first. */
export async function listSaved() {
  const { papers } = await apiFetch<{ papers: Paper[] }>("/api/saved");
  return papers;
}

export function savePaper(id: string) {
  return apiFetch<{ saved: true }>(`/api/saved/${encodeURIComponent(id)}`, { method: "PUT" });
}

export function unsavePaper(id: string) {
  return apiFetch<{ saved: false }>(`/api/saved/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function presignUpload(input: { fileName: string; contentType: string }) {
  return apiFetch<{ url: string; key: string }>("/api/uploads/presign", {
    method: "POST",
    body: input,
  });
}

export type UploadDetails = {
  courseCode: string;
  courseName: string;
  year: number;
  month?: string | null;
  kind: PaperKind;
};

/** One PDF / Word file, or page photos (in order) that the server joins into one PDF. */
export type CreateUploadInput = UploadDetails & ({ key: string; fileName: string } | { pages: string[] });

export function createUpload(input: CreateUploadInput) {
  return apiFetch<{ paper: Paper; status: PaperStatus; reviewNote: string | null }>("/api/uploads", {
    method: "POST",
    body: input,
    timeoutMs: 90_000, // joining many photos takes a while
  });
}

/** The signed-in student's uploads with review status, newest first. */
export async function listMyUploads() {
  const { uploads } = await apiFetch<{ uploads: MyUpload[] }>("/api/uploads/mine");
  return uploads;
}
