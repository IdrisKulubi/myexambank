// Mirrors the API contract in docs/MIGRATION.md (shared with apps/web).

export type PaperKind = "exam" | "cat" | "other";

export type Paper = {
  id: string; // uuid
  title: string; // "BEE 3102 - Electromagnetic fields"
  courseCode: string | null; // "BEE 3102"
  coursePrefix: string | null; // "BEE"
  courseName: string;
  year: number | null;
  month: string | null;
  sitting: string | null; // "July 2023"
  kind: PaperKind;
  fileName: string;
  sizeBytes: number;
  source: "su_plus" | "upload";
  createdAt: string; // ISO
};

export type Me = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: "user" | "uploader" | "admin";
};
