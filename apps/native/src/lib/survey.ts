import { Platform } from "react-native";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { apiFetch } from "./api";

/*
 * "Opportunities" interest survey, shown once per student when they open the app.
 * The answer (or a skip) is saved on the server; the option keys must match
 * apps/web/src/lib/surveys.ts. The server decides whether it is due; the phone only
 * keeps an unsent answer to retry on the next launch, so it never shows twice.
 */

export const SURVEY_KEY = "opportunities_v1";

export type SurveyStep = "intro" | "cv" | "q1" | "y1" | "y2" | "y3" | "n1" | "n2" | "thanks";

export const KINDS = [
  { key: "internships", label: "Internships" },
  { key: "scholarships", label: "Scholarships" },
  { key: "jobs", label: "Jobs" },
  { key: "competitions", label: "Competitions & hackathons" },
  { key: "events", label: "Events & workshops" },
  { key: "volunteering", label: "Volunteering" },
  { key: "exchange", label: "Exchange programmes" },
] as const;

export const NOTIFY = [
  { key: "instant", label: "Right away", sub: "A notification when one is posted", icon: "notifications-outline" },
  { key: "weekly", label: "Weekly roundup", sub: "One summary every Monday", icon: "calendar-outline" },
  { key: "deadline", label: "Near the deadline", sub: "Only when time is running out", icon: "time-outline" },
  { key: "none", label: "I'll check myself", sub: "No notifications", icon: "remove-circle-outline" },
] as const;

export const REASONS = [
  { key: "email_enough", label: "I already check my email" },
  { key: "not_relevant", label: "Not relevant for my year" },
  { key: "too_many_notifications", label: "Too many notifications already" },
  { key: "prefer_other_app", label: "I use another app for this" },
  { key: "other", label: "Something else" },
] as const;

export type SurveySubmission = {
  status: "completed" | "skipped";
  skippedAtStep?: SurveyStep | null;
  interested?: boolean | null;
  answers: { kinds?: string[]; notify?: string; reasons?: string[] };
  comment?: string | null;
  durationMs?: number | null;
};

const DONE_KEY = `survey_${SURVEY_KEY}_done`;
const PENDING_KEY = `survey_${SURVEY_KEY}_pending`;

// True once the survey has been shown in this app session, so other prompts (the
// evening feature-request sheet) neither stack on it nor follow it straight away.
let showingThisSession = false;
export function surveyHasPriority() {
  return showingThisSession;
}
export function setSurveyShowing(v: boolean) {
  showingThisSession = v;
}

async function post(body: SurveySubmission) {
  await apiFetch<{ saved: true }>(`/api/surveys/${SURVEY_KEY}`, {
    method: "POST",
    body: {
      ...body,
      platform: Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web",
      appVersion: Constants.expoConfig?.version ?? null,
    },
  });
}

/**
 * Sends an answer left over from a launch that had no connection.
 * Returns true when nothing is left waiting on this phone.
 */
async function flushPending(): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(PENDING_KEY).catch(() => null);
  if (!raw) return true;
  try {
    await post(JSON.parse(raw) as SurveySubmission);
    await SecureStore.deleteItemAsync(PENDING_KEY).catch(() => undefined);
    return true;
  } catch {
    return false; // still offline (or server down): try again next launch
  }
}

/**
 * Whether to show the survey now. The server is the source of truth, so deleting a
 * student's row in survey_responses shows them the survey again. The phone only
 * remembers an answer it couldn't send yet, so it never re-asks before that lands.
 * Anything uncertain (offline, server not updated yet) means "not now": better to
 * ask on a later launch than to block someone's app on a guess.
 */
export async function isSurveyDue(): Promise<boolean> {
  // Older builds kept a permanent "done" flag here; it would hide the survey forever.
  void SecureStore.deleteItemAsync(DONE_KEY).catch(() => undefined);
  if (!(await flushPending())) return false;
  try {
    const { due } = await apiFetch<{ due: boolean }>(`/api/surveys/${SURVEY_KEY}`, { timeoutMs: 8000 });
    return due;
  } catch {
    return false;
  }
}

/** Remembers the answer on the phone first, then sends it; a failed send is retried next launch. */
export async function submitSurvey(body: SurveySubmission) {
  await SecureStore.setItemAsync(PENDING_KEY, JSON.stringify(body)).catch(() => undefined);
  await flushPending();
}
