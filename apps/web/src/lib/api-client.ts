// Typed fetch helpers for the MyExamHub API contract (see docs/MIGRATION.md).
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

export type FacetCount<T> = { value: T; count: number };
export type SearchFacets = {
  kind: FacetCount<Paper["kind"]>[];
  year: FacetCount<number>[];
  prefix: FacetCount<string>[];
};

/** Result order; left out = best match when searching, newest otherwise. */
export type PaperSort = "newest" | "oldest" | "added" | "az";

export type PaperFilters = {
  prefix?: string;
  year?: number;
  kind?: Paper["kind"];
  sort?: PaperSort;
};

export function searchPapers(
  params: PaperFilters & { q?: string; limit?: number },
): Promise<{ papers: Paper[] }> {
  return apiFetch(withQuery("/api/papers/search", params));
}

/** Search (q optional) plus counts per type, year and programme for the filter chips. */
export function searchPapersWithFacets(
  params: PaperFilters & { q?: string; limit?: number },
): Promise<{ papers: Paper[]; facets: SearchFacets }> {
  return apiFetch(withQuery("/api/papers/search", { ...params, facets: 1 }));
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

/** The paper's bytes, for the in-page viewer (no URL is exposed). */
export async function getPaperBytes(id: string): Promise<ArrayBuffer> {
  const res = await fetch(`/api/papers/${encodeURIComponent(id)}/view`, {
    method: "POST",
    credentials: "include",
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
  return res.arrayBuffer();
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

export type PaperStatus = "pending" | "approved" | "rejected";
export type MyUpload = Paper & { status: PaperStatus; reviewNote: string | null };

export type UploadDetails = {
  courseCode: string;
  courseName: string;
  year: number;
  month?: string | null;
  kind: Paper["kind"];
};

/** One PDF / Word file, or page photos (in order) that the server joins into one PDF. */
export function createUpload(
  body: UploadDetails & ({ key: string; fileName: string } | { pages: string[] }),
): Promise<{ paper: Paper; status: PaperStatus; reviewNote: string | null }> {
  return apiFetch("/api/uploads", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listMyUploads(): Promise<{ uploads: MyUpload[] }> {
  return apiFetch("/api/uploads/mine");
}

/**
 * PUTs a file straight to storage through a presigned URL. XHR (not fetch) so the
 * page can show upload progress (0..1).
 */
export function putToStorage(
  url: string,
  body: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error("The upload didn't go through. Please try again."));
    xhr.onerror = () => reject(new Error("Couldn't upload. Check your connection and try again."));
    xhr.send(body);
  });
}

export type FeatureRequestStatus = "new" | "planned" | "done" | "dismissed";

export type FeatureRequest = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  experience: string | null;
  message: string;
  status: FeatureRequestStatus;
  source: "web" | "ios" | "android";
  appVersion: string | null;
  createdAt: string;
};

/** Open to signed-out visitors: pass `email` when there is no session. */
export function submitFeatureRequest(body: {
  message: string;
  experience?: string | null;
  email?: string | null;
  phone?: string | null;
}): Promise<{ request: { id: string } }> {
  return apiFetch("/api/feature-requests", {
    method: "POST",
    body: JSON.stringify({ ...body, source: "web" }),
  });
}

export function listFeatureRequests(
  status: FeatureRequestStatus | "all",
): Promise<{ requests: FeatureRequest[] }> {
  return apiFetch(withQuery("/api/admin/feature-requests", { status }));
}

export type SurveyCounts = Record<string, number>;

export type SurveyResults = {
  survey: {
    key: string;
    title: string;
    question: string;
    labels: { kinds: Record<string, string>; notify: Record<string, string>; reasons: Record<string, string> };
  };
  summary: {
    total: number;
    completed: number;
    skipped: number;
    yes: number;
    no: number;
    avgDurationMs: number | null;
    truncated: boolean;
  };
  kinds: SurveyCounts;
  notify: SurveyCounts;
  reasons: SurveyCounts;
  skippedAt: SurveyCounts;
  platforms: SurveyCounts;
  comments: {
    id: string;
    comment: string;
    interested: boolean | null;
    platform: string | null;
    createdAt: string;
  }[];
};

export type SurveySubmission = {
  status: "completed" | "skipped";
  skippedAtStep?: string | null;
  interested?: boolean | null;
  answers: { kinds?: string[]; notify?: string; reasons?: string[] };
  comment?: string | null;
  platform?: "web" | "ios" | "android";
  durationMs?: number | null;
};

/** Whether the signed-in student still has to see this survey. */
export function getSurveyDue(key: string): Promise<{ due: boolean }> {
  return apiFetch(`/api/surveys/${encodeURIComponent(key)}`);
}

export function submitSurvey(key: string, body: SurveySubmission): Promise<{ saved: true }> {
  return apiFetch(`/api/surveys/${encodeURIComponent(key)}`, { method: "POST", body: JSON.stringify(body) });
}

export function getSurveyResults(key: string): Promise<SurveyResults> {
  return apiFetch(`/api/admin/surveys/${encodeURIComponent(key)}`);
}

export function setFeatureRequestStatus(
  id: string,
  status: FeatureRequestStatus,
): Promise<{ request: { id: string; status: FeatureRequestStatus } }> {
  return apiFetch(`/api/admin/feature-requests/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export type UploadStatus = "pending" | "approved" | "rejected";

export type AdminUpload = Paper & {
  status: UploadStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  uploader: { name: string | null; email: string } | null;
};

export function listAdminUploads(status: UploadStatus): Promise<{ uploads: AdminUpload[] }> {
  return apiFetch(withQuery("/api/admin/uploads", { status }));
}

export function reviewUpload(
  id: string,
  body: { action: "approve" | "reject"; note?: string | null },
): Promise<{ upload: { id: string; status: UploadStatus } }> {
  return apiFetch(`/api/admin/uploads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export type AdminSettings ={ reviewerLogin: boolean };

export function getAdminSettings(): Promise<AdminSettings> {
  return apiFetch("/api/admin/settings");
}

export function setReviewerLoginEnabled(reviewerLogin: boolean): Promise<AdminSettings> {
  return apiFetch("/api/admin/settings", {
    method: "PATCH",
    body: JSON.stringify({ reviewerLogin }),
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
