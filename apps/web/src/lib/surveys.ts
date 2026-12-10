import { z } from "zod";

/*
 * In-app surveys the API accepts. The app shows a survey once per student; the
 * answer (or the skip) is saved to survey_responses and summarised at /admin/surveys.
 * Option keys here must match the app (apps/native/src/lib/survey.ts).
 */

export const OPPORTUNITIES_V1 = {
  key: "opportunities_v1",
  title: "School opportunities feed",
  question: "Would you want the opportunities your school emails out, right here?",
  steps: ["intro", "cv", "q1", "y1", "y2", "y3", "n1", "n2", "thanks"],
  kinds: {
    internships: "Internships",
    scholarships: "Scholarships",
    jobs: "Jobs",
    competitions: "Competitions & hackathons",
    events: "Events & workshops",
    volunteering: "Volunteering",
    exchange: "Exchange programmes",
  },
  notify: {
    instant: "Right away",
    weekly: "Weekly roundup",
    deadline: "Near the deadline",
    none: "I'll check myself",
  },
  reasons: {
    email_enough: "I already check my email",
    not_relevant: "Not relevant for my year",
    too_many_notifications: "Too many notifications already",
    prefer_other_app: "I use another app for this",
    other: "Something else",
  },
} as const;

export const SURVEYS = { [OPPORTUNITIES_V1.key]: OPPORTUNITIES_V1 } as const;
export type SurveyKey = keyof typeof SURVEYS;

export function isSurveyKey(key: string): key is SurveyKey {
  return Object.prototype.hasOwnProperty.call(SURVEYS, key);
}

const keysOf = <T extends Record<string, string>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

const o = OPPORTUNITIES_V1;

export const opportunitiesBodySchema = z
  .object({
    status: z.enum(["completed", "skipped"]),
    skippedAtStep: z.enum(o.steps).nullish(),
    interested: z.boolean().nullish(),
    answers: z
      .object({
        kinds: z.array(z.enum(keysOf(o.kinds))).max(10).optional(),
        notify: z.enum(keysOf(o.notify)).optional(),
        reasons: z.array(z.enum(keysOf(o.reasons))).max(10).optional(),
      })
      .default({}),
    comment: z.string().trim().max(500).nullish(),
    platform: z.enum(["ios", "android", "web"]).nullish(),
    appVersion: z.string().trim().max(40).nullish(),
    durationMs: z.number().int().min(0).max(24 * 60 * 60 * 1000).nullish(),
  })
  .refine((b) => b.status === "skipped" || typeof b.interested === "boolean", {
    message: "A completed survey needs a yes or no",
    path: ["interested"],
  });
