import { relations, sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ============================================
// Better Auth tables (user / session / account / verification)
// ============================================

export type UserRole = "user" | "uploader" | "admin";

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    role: text("role").$type<UserRole>().default("user").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("user_email_idx").on(table.email)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ============================================
// Papers
// ============================================

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export type PaperKind = "exam" | "cat" | "other";
export type PaperSource = "su_plus" | "upload";
/**
 * Review state. Only "approved" papers are listed, searched or opened by other students.
 * Student uploads start "pending"; admins / uploaders publish straight to "approved".
 */
export type PaperStatus = "pending" | "approved" | "rejected";

// GIN indexes on `search` and `search_text gin_trgm_ops` (plus the pg_trgm
// extension) live in the custom migration `drizzle/0001_search.sql`.
export const papers = pgTable(
  "papers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    courseCode: text("course_code"),
    coursePrefix: text("course_prefix"),
    courseName: text("course_name").notNull(),
    year: integer("year"),
    month: text("month"),
    sitting: text("sitting"),
    kind: text("kind").$type<PaperKind>().default("exam").notNull(),
    r2Key: text("r2_key").notNull().unique(),
    fileName: text("file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    source: text("source").$type<PaperSource>().notNull(),
    sourceId: text("source_id").unique(),
    sourceUrl: text("source_url"),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<PaperStatus>().default("approved").notNull(),
    reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** Shown to the uploader when an upload is not approved. */
    reviewNote: text("review_note"),
    searchText: text("search_text").notNull(),
    search: tsvector("search").generatedAlwaysAs(
      sql`to_tsvector('simple', search_text)`,
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("papers_course_code_year_idx").on(
      table.courseCode,
      table.year.desc(),
    ),
    index("papers_year_id_idx").on(table.year.desc().nullsLast(), table.id),
    index("papers_status_created_idx").on(table.status, table.createdAt.desc()),
    index("papers_uploaded_by_created_idx").on(table.uploadedBy, table.createdAt.desc()),
  ],
);

// ============================================
// Problem reports (Me → Report a Problem). Read by the admin dashboard.
// ============================================

export const PROBLEM_CATEGORIES = [
  "wrong_paper", // wrong or mislabelled course, year or sitting
  "unreadable", // missing pages, blank or unreadable PDF
  "duplicate",
  "inappropriate", // shouldn't be on MyExamHub (copyright, personal info)
  "app_bug",
  "other",
] as const;
export type ProblemCategory = (typeof PROBLEM_CATEGORIES)[number];
export type ProblemStatus = "open" | "resolved" | "dismissed";

export const problemReports = pgTable(
  "problem_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Kept (set null) when the reporter deletes their account.
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    category: text("category").$type<ProblemCategory>().notNull(),
    // Optional link to a specific paper, for reports filed from a paper screen.
    paperId: uuid("paper_id").references(() => papers.id, { onDelete: "set null" }),
    // Free text the student typed, e.g. "BBS 1101 May 2024".
    paperRef: text("paper_ref"),
    message: text("message").notNull(),
    status: text("status").$type<ProblemStatus>().default("open").notNull(),
    appVersion: text("app_version"),
    platform: text("platform"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [index("problem_reports_status_created_idx").on(table.status, table.createdAt.desc())],
);

// ============================================
// Feature requests (floating "Request a feature" button on web, twice-daily prompt
// in the app). Read by the admin page at /admin/requests.
// ============================================

export type FeatureRequestStatus = "new" | "planned" | "done" | "dismissed";
export type FeatureRequestSource = "web" | "ios" | "android";

export const featureRequests = pgTable(
  "feature_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Kept (set null) when the student deletes their account; `email` is the contact copy.
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    // Captured on every request: from the account when signed in, typed otherwise.
    email: text("email").notNull(),
    name: text("name"),
    // Optional, so we can call or WhatsApp the student to clarify a request.
    phone: text("phone"),
    // "How is your experience so far?" (optional free text)
    experience: text("experience"),
    // "What would you like us to add?"
    message: text("message").notNull(),
    status: text("status").$type<FeatureRequestStatus>().default("new").notNull(),
    source: text("source").$type<FeatureRequestSource>().default("web").notNull(),
    appVersion: text("app_version"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("feature_requests_status_created_idx").on(table.status, table.createdAt.desc()),
    index("feature_requests_email_created_idx").on(table.email, table.createdAt.desc()),
  ],
);

// ============================================
// In-app surveys (e.g. "opportunities_v1": would students want school opportunities
// in the app?). One row per (survey, student): answered or skipped, never shown twice.
// Read by the admin page at /admin/surveys.
// ============================================

export type SurveyStatus = "completed" | "skipped";

/** Answers for "opportunities_v1". Other surveys add their own optional keys. */
export type SurveyAnswers = {
  kinds?: string[];
  notify?: string;
  reasons?: string[];
};

export const surveyResponses = pgTable(
  "survey_responses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    surveyKey: text("survey_key").notNull(),
    // Kept (set null) when the student deletes their account.
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    status: text("status").$type<SurveyStatus>().notNull(),
    // The step the student skipped on ("intro", "q1", "y1"…); null when completed.
    skippedAtStep: text("skipped_at_step"),
    // Answer to the main yes/no question; null when skipped before answering it.
    interested: boolean("interested"),
    answers: jsonb("answers").$type<SurveyAnswers>().default({}).notNull(),
    comment: text("comment"),
    platform: text("platform"),
    appVersion: text("app_version"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("survey_responses_key_user_idx").on(table.surveyKey, table.userId),
    index("survey_responses_key_created_idx").on(table.surveyKey, table.createdAt.desc()),
  ],
);

// ============================================
// Saved papers (Me → Saved). One row per (student, paper); removed with either side.
// ============================================

export const savedPapers = pgTable(
  "saved_papers",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    paperId: uuid("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.paperId] }),
    index("saved_papers_user_created_idx").on(table.userId, table.createdAt.desc()),
  ],
);

// ============================================
// Relations
// ============================================

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  papers: many(papers, { relationName: "uploader" }),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const papersRelations = relations(papers, ({ one }) => ({
  uploader: one(user, { fields: [papers.uploadedBy], references: [user.id], relationName: "uploader" }),
}));

export const problemReportsRelations = relations(problemReports, ({ one }) => ({
  reporter: one(user, { fields: [problemReports.userId], references: [user.id] }),
  paper: one(papers, { fields: [problemReports.paperId], references: [papers.id] }),
}));

export const featureRequestsRelations = relations(featureRequests, ({ one }) => ({
  requester: one(user, { fields: [featureRequests.userId], references: [user.id] }),
}));

// App settings: small admin-controlled switches (key -> boolean).
// "reviewer_login_enabled" shows the "Reviewer login" button on sign-in.
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").default(false).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
});

export const savedPapersRelations =relations(savedPapers, ({ one }) => ({
  user: one(user, { fields: [savedPapers.userId], references: [user.id] }),
  paper: one(papers, { fields: [savedPapers.paperId], references: [papers.id] }),
}));
