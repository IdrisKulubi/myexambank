// Typed fetch helpers for the MyExamBank API contract (see docs/MIGRATION.md).
// Browser-only: requests go to the same origin with the Better Auth cookie.

export type Paper = {
  id: string;
  title: string;
  courseCode: string | null;
  coursePrefix: string | null;
  courseName: string;
  year: number | null;
  month: string | null;
  sitting: string | null;
  kind: "exam" | "cat" | "other";
  fileName: string;
  sizeBytes: number;
  source: "su_plus" | "upload";
  createdAt: string;
};

export type Me = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: "user" | "uploader" | "admin";
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Query = Record<string, string | number | null | undefined>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // non-JSON error body
    }
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}

export function getMe(): Promise<{ user: Me }> {
  return apiFetch("/api/me");
}

export function listPapers(params?: {
  cursor?: string | null;
  limit?: number;
}): Promise<{ papers: Paper[]; nextCursor: string | null }> {
  return apiFetch(withQuery("/api/papers", params));
}

export function searchPapers(params: {
  q: string;
  prefix?: string;
  year?: number;
  kind?: Paper["kind"];
  limit?: number;
}): Promise<{ papers: Paper[] }> {
  return apiFetch(withQuery("/api/papers/search", params));
}

export function getPapersByCourse(code: string): Promise<{ papers: Paper[] }> {
  return apiFetch(withQuery("/api/papers/by-course", { code }));
}

export function getPaper(id: string): Promise<{ paper: Paper }> {
  return apiFetch(`/api/papers/${encodeURIComponent(id)}`);
}

export function getDownloadUrl(
  id: string,
): Promise<{ url: string; expiresIn: number }> {
  return apiFetch(`/api/papers/${encodeURIComponent(id)}/download`, {
    method: "POST",
  });
}

export function presignUpload(body: {
  fileName: string;
  contentType: string;
}): Promise<{ url: string; key: string }> {
  return apiFetch("/api/uploads/presign", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function createUpload(body: {
  key: string;
  fileName: string;
  courseCode: string;
  courseName: string;
  year: number;
  month?: string;
  kind: Paper["kind"];
}): Promise<{ paper: Paper }> {
  return apiFetch("/api/uploads", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
