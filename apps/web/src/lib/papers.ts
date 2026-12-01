import { eq } from "drizzle-orm";
import { papers } from "@/db/schema";
import type { PaperKind, PaperSource, PaperStatus, UserRole } from "@/db/schema";

/** WHERE clause for everything other students can list, search or open. */
export const isPublished = eq(papers.status, "approved");

/** A pending / rejected paper is visible only to whoever uploaded it, and to admins. */
export function canSeePaper(
  row: { status: PaperStatus; uploadedBy: string | null },
  viewer: { id: string; role: UserRole } | null,
): boolean {
  if (row.status === "approved") return true;
  if (!viewer) return false;
  return viewer.role === "admin" || viewer.id === row.uploadedBy;
}

/** The uploader's own view of an upload, including review state. */
export type MyUpload = Paper & { status: PaperStatus; reviewNote: string | null };

/** Public JSON shape (see docs/MIGRATION.md). `r2Key` is never exposed. */
export type Paper = {
  id: string;
  title: string;
  courseCode: string | null;
  coursePrefix: string | null;
  courseName: string;
  year: number | null;
  month: string | null;
  sitting: string | null;
  kind: PaperKind;
  fileName: string;
  sizeBytes: number;
  source: PaperSource;
  createdAt: string;
};

/** Columns to select for a `Paper` (excludes r2Key / search columns). */
export const paperColumns = {
  id: papers.id,
  title: papers.title,
  courseCode: papers.courseCode,
  coursePrefix: papers.coursePrefix,
  courseName: papers.courseName,
  year: papers.year,
  month: papers.month,
  sitting: papers.sitting,
  kind: papers.kind,
  fileName: papers.fileName,
  sizeBytes: papers.sizeBytes,
  source: papers.source,
  createdAt: papers.createdAt,
};

type PaperRowLike = {
  id: string;
  title: string;
  courseCode: string | null;
  coursePrefix: string | null;
  courseName: string;
  year: number | null;
  month: string | null;
  sitting: string | null;
  kind: string;
  fileName: string;
  sizeBytes: number;
  source: string;
  createdAt: Date | string;
};

export function toPaper(row: PaperRowLike): Paper {
  return {
    id: row.id,
    title: row.title,
    courseCode: row.courseCode,
    coursePrefix: row.coursePrefix,
    courseName: row.courseName,
    year: row.year,
    month: row.month,
    sitting: row.sitting,
    kind: (row.kind as PaperKind) ?? "exam",
    fileName: row.fileName,
    sizeBytes: Number(row.sizeBytes),
    source: row.source as PaperSource,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : new Date(row.createdAt).toISOString(),
  };
}

/** Normalises a course code: "bee3102" / "BEE  3102" -> "BEE 3102". */
export function normalizeCourseCode(input: string): string {
  const compact = input.trim().toUpperCase().replace(/\s+/g, "");
  const m = compact.match(/^([A-Z]+)(\d+[A-Z]?)$/);
  if (m) return `${m[1]} ${m[2]}`;
  return input.trim().toUpperCase().replace(/\s+/g, " ");
}

export function coursePrefixOf(code: string | null): string | null {
  if (!code) return null;
  const m = code.match(/^([A-Z]+)/i);
  return m ? m[1].toUpperCase() : null;
}

/** `<code> <codeNoSpace> <name> <sitting> [CAT]` */
export function buildSearchText(p: {
  courseCode: string | null;
  courseName: string;
  sitting: string | null;
  kind: PaperKind;
}): string {
  const parts: string[] = [];
  if (p.courseCode) {
    parts.push(p.courseCode, p.courseCode.replace(/\s+/g, ""));
  }
  parts.push(p.courseName);
  if (p.sitting) parts.push(p.sitting);
  if (p.kind === "cat") parts.push("CAT");
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

// ---- opaque cursor for (year desc nulls last, id) ordering ----

export type PaperCursor = { y: number | null; id: string };

export function encodeCursor(c: PaperCursor): string {
  return Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
}

export function decodeCursor(s: string): PaperCursor | null {
  try {
    const v = JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
    if (
      v &&
      typeof v === "object" &&
      typeof v.id === "string" &&
      (v.y === null || Number.isInteger(v.y))
    ) {
      return { y: v.y, id: v.id };
    }
    return null;
  } catch {
    return null;
  }
}
