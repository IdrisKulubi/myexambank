"use client";

import { useEffect, useState } from "react";
import LogoLoader from "@/components/common/LogoLoader";
import { ApiError, getSurveyResults, type SurveyCounts, type SurveyResults } from "@/lib/api-client";

const STEP_LABEL: Record<string, string> = {
  intro: "Intro",
  cv: "CV builder preview",
  q1: "Main question",
  y1: "What kinds (yes)",
  y2: "How to notify (yes)",
  y3: "Comment (yes)",
  n1: "Reasons (no)",
  n2: "Comment (no)",
  thanks: "Thank-you screen",
  unknown: "Unknown",
};

const PLATFORM_LABEL: Record<string, string> = { ios: "iOS", android: "Android", web: "Web", unknown: "Unknown" };

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string; status?: number }
  | { kind: "ready"; data: SurveyResults };

function pct(n: number, of: number) {
  return of ? Math.round((n / of) * 100) : 0;
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-gray-600">{label}</p>
      <p className="mt-1 font-montserrat text-3xl font-semibold tabular-nums text-black">{value}</p>
      {hint && <p className="mt-1 text-sm text-gray-500">{hint}</p>}
    </div>
  );
}

/** Horizontal bars, largest first, with a count and a share of `of`. */
function Bars({
  title,
  counts,
  labels,
  of,
  empty = "No answers yet.",
}: {
  title: string;
  counts: SurveyCounts;
  labels: Record<string, string>;
  of: number;
  empty?: string;
}) {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] ?? 0;
  return (
    <section className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm">
      <h2 className="font-montserrat text-base font-semibold text-black">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">{empty}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map(([key, n]) => (
            <li key={key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-gray-900">{labels[key] ?? key}</span>
                <span className="tabular-nums text-gray-600">
                  {n} · {pct(n, of)}%
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-gray-100">
                <div className="h-2 rounded-full bg-primary" style={{ width: `${max ? (n / max) * 100 : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function SurveysAdmin({ surveyKey }: { surveyKey: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    getSurveyResults(surveyKey)
      .then((data) => !cancelled && setState({ kind: "ready", data }))
      .catch((e: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message: e instanceof Error ? e.message : "Couldn't load survey results",
          status: e instanceof ApiError ? e.status : undefined,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [surveyKey]);

  if (state.kind === "loading") {
    return (
      <div className="flex justify-center py-16">
        <LogoLoader size={48} label="Loading survey results" />
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <p className="rounded-2xl bg-white px-6 py-10 text-center text-gray-600">
        {state.status === 403 ? "This page is for admins only." : state.message}
      </p>
    );
  }

  const { survey, summary: s, kinds, notify, reasons, skippedAt, platforms, comments } = state.data;
  const answered = s.yes + s.no;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-montserrat text-xl font-semibold text-black">{survey.title}</h2>
        <p className="mt-1 text-gray-600">&ldquo;{survey.question}&rdquo;</p>
      </div>

      {s.total === 0 ? (
        <p className="rounded-2xl border border-[#EAECF0] bg-white px-6 py-12 text-center text-gray-500">
          No responses yet. Students see this survey the next time they open the app.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Responses" value={s.total} />
            <Stat label="Completed" value={s.completed} hint={`${pct(s.completed, s.total)}% of responses`} />
            <Stat label="Skipped" value={s.skipped} hint={`${pct(s.skipped, s.total)}% of responses`} />
            <Stat
              label="Avg. time to finish"
              value={s.avgDurationMs == null ? "–" : `${Math.round(s.avgDurationMs / 1000)}s`}
            />
          </div>

          <section className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-montserrat text-base font-semibold text-black">Would they use it?</h2>
              <p className="text-sm text-gray-600">{answered} answered the main question</p>
            </div>
            <div className="mt-4 flex h-10 overflow-hidden rounded-xl bg-gray-100 text-sm font-semibold">
              {s.yes > 0 && (
                <div
                  className="flex items-center bg-primary px-3 text-white"
                  style={{ width: `${pct(s.yes, answered)}%` }}
                >
                  Yes {pct(s.yes, answered)}%
                </div>
              )}
              {s.no > 0 && (
                <div
                  className="flex items-center justify-end bg-orange-200 px-3 text-orange-950"
                  style={{ width: `${pct(s.no, answered)}%` }}
                >
                  Not really {pct(s.no, answered)}%
                </div>
              )}
            </div>
            <p className="mt-2 text-sm text-gray-600">
              {s.yes} yes · {s.no} not really
            </p>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Bars title="What they want to see (yes)" counts={kinds} labels={survey.labels.kinds} of={s.yes} />
            <Bars title="How to tell them (yes)" counts={notify} labels={survey.labels.notify} of={s.yes} />
            <Bars title="Why not (not really)" counts={reasons} labels={survey.labels.reasons} of={s.no} />
            <Bars title="Where people skipped" counts={skippedAt} labels={STEP_LABEL} of={s.skipped} empty="Nobody skipped." />
            <Bars title="Platform" counts={platforms} labels={PLATFORM_LABEL} of={s.total} />
          </div>

          <section className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm">
            <h2 className="font-montserrat text-base font-semibold text-black">Comments ({comments.length})</h2>
            {comments.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">No comments yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-gray-100">
                {comments.map((c) => (
                  <li key={c.id} className="py-3">
                    <p className="whitespace-pre-wrap text-gray-900">{c.comment}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {c.interested === true ? "Said yes" : c.interested === false ? "Said not really" : "No answer"}
                      {" · "}
                      {PLATFORM_LABEL[c.platform ?? "unknown"] ?? c.platform}
                      {" · "}
                      {new Date(c.createdAt).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {s.truncated && <p className="text-sm text-gray-500">Showing the latest 20,000 responses.</p>}
        </>
      )}
    </div>
  );
}
