# Opportunities interest survey: flow and data model

Goal: before building the "school opportunities" feed (internships, scholarships,
competitions… forwarded from school email), ask students whether they want it and
what it should look like. The admin sees the answers in `/admin`.

## Rules

- Shown once per signed-in user, when they open the app (after the splash, ~1 s settle).
- Blocks the app until it is **answered or skipped**. "Skip" is visible on every step.
- At most 3 taps on the "yes" path before the optional free-text step. No step asks
  for personal data.
- Answers are saved when the flow ends (complete or skip). If the network fails, the
  answer is queued on the device and retried; the survey is never shown twice.
- Survey key `opportunities_v1`. A new version of the question gets a new key, so
  the same table and admin page serve later surveys.

## Flow

```
intro ──▶ Q1 "Would you want school opportunities here?"
             ├─ Yes ──▶ Y1 what kinds (multi)  ──▶ Y2 how to hear about them (single) ──▶ Y3 anything else (text, optional) ──▶ thanks
             └─ Not really ──▶ N1 why not (multi) ──▶ N2 what would change your mind (text, optional) ──▶ thanks
Skip on any step ──▶ saved as skipped (with the step it was skipped on) ──▶ app
```

| Step | Prompt | Input | Options |
|---|---|---|---|
| intro | "Your school's opportunities, in one place" | none | Continue |
| q1 | "Would you want to see opportunities your school shares, right here?" | single | `yes` · `no` |
| y1 | "What would you want to see?" | multi, ≥1 | `internships`, `scholarships`, `jobs`, `competitions`, `events`, `volunteering`, `exchange` |
| y2 | "How should we tell you about new ones?" | single | `instant` (push as soon as it's posted), `weekly` (weekly roundup), `deadline` (only when a deadline is close), `none` (I'll check myself) |
| y3 | "Anything that would make it more useful?" | text ≤500, optional | — |
| n1 | "Fair enough. What's the reason?" | multi, ≥1 | `email_enough`, `not_relevant`, `too_many_notifications`, `prefer_other_app`, `other` |
| n2 | "What would make it worth it for you?" | text ≤500, optional | — |
| thanks | "Thanks! You're helping shape MyExamHub." | none | Done |

## Data model (Drizzle, `apps/web/src/db/schema.ts`)

```ts
export const surveyResponses = pgTable(
  "survey_responses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    surveyKey: text("survey_key").notNull(),            // "opportunities_v1"
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    status: text("status").notNull(),                   // "completed" | "skipped"
    skippedAtStep: text("skipped_at_step"),             // "intro" | "q1" | "y1" … (null when completed)
    interested: boolean("interested"),                  // q1; null if skipped before answering
    answers: jsonb("answers").$type<SurveyAnswers>().notNull().default({}),
    comment: text("comment"),                           // y3 / n2 free text
    platform: text("platform"),                         // "ios" | "android" | "web"
    appVersion: text("app_version"),
    durationMs: integer("duration_ms"),                 // time from first view to finish
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("survey_responses_user_key").on(t.surveyKey, t.userId)],
);

type SurveyAnswers = {
  kinds?: string[];          // y1
  notify?: "instant" | "weekly" | "deadline" | "none"; // y2
  reasons?: string[];        // n1
};
```

The unique index makes a retry from the device an upsert, not a duplicate.

## API

- `GET  /api/surveys/opportunities_v1` → `{ due: boolean }` for the signed-in student (false once answered or skipped).
- `POST /api/surveys/opportunities_v1` → body validated with zod (`apps/web/src/lib/surveys.ts`); the first answer wins, retries are ignored.
- `GET  /api/admin/surveys/opportunities_v1` → totals and breakdowns for `/admin/surveys` (admins only).

## Admin (`/admin/surveys`)

- Funnel: shown → answered q1 → completed, and skip rate per step.
- Yes vs not really, as counts and %.
- Bar lists for `kinds`, `notify`, `reasons`.
- Latest comments, newest first, with platform and date (no email shown by default).
