"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, Download, ExternalLink, FileText, LogIn } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import GetAppDialog, { type GetAppIntent } from "@/components/app/GetAppDialog";
import {
  ApiError,
  formatBytes,
  getDownloadUrl,
  getPaper,
  getPapersByCourse,
  type Paper,
} from "@/lib/api-client";
import PaperRow, { KindBadge, paperSitting } from "./PaperRow";
import LogoLoader from "@/components/common/LogoLoader";
import { markViewed, useViewedIds } from "@/lib/viewed";

type Load<T> =
  | { status: "loading" }
  | { status: "error"; message: string; notFound?: boolean }
  | { status: "ready"; data: T };

type KindFilter = "all" | Paper["kind"];
type YearKey = number | "undated";
const KIND_LABEL: Record<Paper["kind"], string> = { exam: "Exams", cat: "CATs", other: "Other" };

function TimelineChip({
  selected,
  onClick,
  children,
  current,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  /** Marks the year of the paper being viewed. */
  current?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-montserrat text-sm font-medium tabular-nums transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        selected
          ? "border-primary bg-primary text-white"
          : "border-[#EAECF0] bg-white text-gray-700 hover:border-primary/40"
      }`}
    >
      {children}
      {current && !selected && (
        <span className="absolute -top-0.5 right-1 h-2 w-2 rounded-full bg-primary" aria-label="This paper's year" />
      )}
    </button>
  );
}

const yearKey = (p: Paper): YearKey => p.year ?? "undated";
const byYearDesc = (a: YearKey, b: YearKey) =>
  a === "undated" ? 1 : b === "undated" ? -1 : b - a;

/**
 * Every sitting of the course as a timeline: switch Exams/CATs, tap a year to
 * narrow to it, papers grouped under their year, and the ones you've opened
 * in this browser marked.
 */
function SittingsList({ paper }: { paper: Paper }) {
  const code = paper.courseCode;
  const [state, setState] = useState<Load<Paper[]>>({ status: "loading" });
  const [kind, setKind] = useState<KindFilter>("all");
  const [year, setYear] = useState<YearKey | null>(null);
  const viewed = useViewedIds();

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    getPapersByCourse(code)
      .then(({ papers }) => {
        if (!cancelled) setState({ status: "ready", data: papers });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setState({
            status: "error",
            message:
              err instanceof Error ? err.message : "Could not load sittings",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (!code) return null;

  const all = state.status === "ready" ? state.data : [];
  const kindCounts = (["exam", "cat", "other"] as const)
    .map((k) => ({ k, n: all.filter((p) => p.kind === k).length }))
    .filter((x) => x.n > 0);
  const ofKind = kind === "all" ? all : all.filter((p) => p.kind === kind);
  const years = [...new Set(ofKind.map(yearKey))].sort(byYearDesc);
  const activeYear = year !== null && years.includes(year) ? year : null;
  const groups = years
    .filter((y) => activeYear === null || y === activeYear)
    .map((y) => ({ y, papers: ofKind.filter((p) => yearKey(p) === y) }));
  const viewedSet = new Set(viewed);
  const opened = all.filter((p) => viewedSet.has(p.id)).length;

  return (
    <section className="mt-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h2 className="font-montserrat text-lg font-semibold text-gray-900">
          All sittings of {code}
        </h2>
        {all.length > 0 && (
          <p className="text-sm text-gray-500">
            {all.length} {all.length === 1 ? "paper" : "papers"}
            {opened > 0 && ` · ${opened} opened`}
          </p>
        )}
      </div>

      {all.length > 1 && (kindCounts.length > 1 || years.length > 1) && (
        <div className="mb-4 space-y-2.5">
          {kindCounts.length > 1 && (
            <div
              className="inline-flex rounded-full border border-[#EAECF0] bg-white p-1"
              role="group"
              aria-label="Paper type"
            >
              {[{ k: "all" as const, n: all.length }, ...kindCounts].map(({ k, n }) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={`rounded-full px-3.5 py-1 font-montserrat text-sm font-medium transition-colors duration-150 ${
                    kind === k ? "bg-primary text-white" : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {k === "all" ? "All" : KIND_LABEL[k]}{" "}
                  <span className={kind === k ? "text-white/80" : "text-gray-400"}>{n}</span>
                </button>
              ))}
            </div>
          )}
          {years.length > 1 && (
            <div
              role="group"
              aria-label="Year"
              className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1 [mask-image:linear-gradient(90deg,transparent,#000_8px,#000_calc(100%-24px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <TimelineChip selected={activeYear === null} onClick={() => setYear(null)}>
                All years
              </TimelineChip>
              {years.map((y) => (
                <TimelineChip
                  key={y}
                  selected={activeYear === y}
                  onClick={() => setYear(activeYear === y ? null : y)}
                  current={yearKey(paper) === y}
                >
                  {y === "undated" ? "Undated" : y}
                  <span className={activeYear === y ? "text-xs text-white/80" : "text-xs text-gray-400"}>
                    {ofKind.filter((p) => yearKey(p) === y).length}
                  </span>
                </TimelineChip>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#EAECF0] bg-white shadow-sm">
        {state.status === "loading" ? (
          <div className="flex justify-center px-6 py-8">
            <LogoLoader size={40} label="Loading sittings" />
          </div>
        ) : state.status === "error" ? (
          <p className="px-6 py-8 text-center text-gray-500">{state.message}</p>
        ) : all.length === 0 ? (
          <p className="px-6 py-8 text-center text-gray-500">No other sittings found.</p>
        ) : (
          groups.map((g, i) => (
            <div key={g.y} className={i > 0 ? "border-t border-[#EAECF0]" : undefined}>
              <div className="flex items-center gap-3 border-b border-[#EAECF0] bg-[#F5F7FA] px-4 py-2 sm:px-6">
                <span className="font-montserrat text-sm font-semibold text-gray-900">
                  {g.y === "undated" ? "Undated" : g.y}
                </span>
                <span className="text-xs text-gray-500">
                  {g.papers.length} {g.papers.length === 1 ? "paper" : "papers"}
                </span>
              </div>
              <ul className="divide-y divide-[#EAECF0]">
                {g.papers.map((p) => (
                  <PaperRow
                    key={p.id}
                    paper={p}
                    highlight={p.id === paper.id}
                    viewed={viewedSet.has(p.id)}
                  />
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default function PaperDetails({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<{ id: string; state: Load<Paper> }>({
    id,
    state: { status: "loading" },
  });
  // Derived: a different id than the one loaded means we are loading again.
  const state: Load<Paper> =
    loaded.id === id ? loaded.state : { status: "loading" };
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [getApp, setGetApp] = useState<GetAppIntent | null>(null);
  const { data: session, isPending: sessionPending } = useSession();
  const signedOut = !sessionPending && !session;

  useEffect(() => {
    let cancelled = false;
    getPaper(id)
      .then(({ paper }) => {
        if (!cancelled)
          setLoaded({ id, state: { status: "ready", data: paper } });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoaded({
          id,
          state: {
            status: "error",
            notFound: err instanceof ApiError && err.status === 404,
            message:
              err instanceof Error ? err.message : "Could not load paper",
          },
        });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function openPdf() {
    setOpenError(null);
    setOpening(true);
    // Open the tab synchronously so popup blockers allow it, then point it at
    // the signed URL once the API responds.
    const tab = window.open("about:blank", "_blank");
    try {
      const { url } = await getDownloadUrl(id);
      markViewed(id);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.open(url, "_blank", "noopener");
      }
    } catch (err) {
      tab?.close();
      setOpenError(err instanceof Error ? err.message : "Could not open PDF");
    } finally {
      setOpening(false);
    }
  }

  const back = (
    <Link
      href="/papers"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-primary"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      All papers
    </Link>
  );

  if (state.status === "loading") {
    return (
      <div>
        {back}
        <div className="mt-6 flex h-48 items-center justify-center rounded-2xl bg-white">
          <LogoLoader size={56} label="Loading paper" />
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div>
        {back}
        <div className="mt-6 rounded-2xl border border-[#EAECF0] bg-white px-6 py-12 text-center">
          <p className="font-montserrat text-lg font-semibold text-gray-900">
            {state.notFound ? "Paper not found" : "Something went wrong"}
          </p>
          {!state.notFound && (
            <p className="mt-2 text-gray-500">{state.message}</p>
          )}
        </div>
      </div>
    );
  }

  const paper = state.data;
  const sitting = paperSitting(paper);

  return (
    <div>
      {back}
      <article className="mt-6 rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          {paper.courseCode && (
            <span className="font-montserrat text-sm font-semibold text-primary">
              {paper.courseCode}
            </span>
          )}
          <KindBadge kind={paper.kind} />
        </div>
        <h1 className="mt-2 font-montserrat text-2xl font-semibold tracking-tight text-black sm:text-3xl">
          {paper.courseName}
        </h1>
        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-gray-500">Sitting</dt>
            <dd className="mt-0.5 font-medium text-gray-900">
              {sitting ?? "Unknown"}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">Type</dt>
            <dd className="mt-0.5 font-medium text-gray-900">
              {paper.kind === "cat"
                ? "CAT"
                : paper.kind === "exam"
                  ? "Exam"
                  : "Other"}
            </dd>
          </div>
          <div>
            <dt className="text-gray-500">File</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-gray-900">
              <FileText className="h-4 w-4 text-gray-400" aria-hidden="true" />
              PDF · {formatBytes(paper.sizeBytes)}
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {signedOut ? (
            <Link
              href={`/sign-in?redirect=${encodeURIComponent(`/papers/${paper.id}`)}`}
              className="button inline-flex items-center gap-2 px-6 py-3 font-montserrat text-base font-semibold text-white"
            >
              <LogIn className="h-5 w-5" aria-hidden="true" />
              Sign in to open PDF
            </Link>
          ) : (
            <button
              type="button"
              onClick={openPdf}
              disabled={opening || sessionPending}
              className="button inline-flex items-center gap-2 px-6 py-3 font-montserrat text-base font-semibold text-white disabled:opacity-60"
            >
              <ExternalLink className="h-5 w-5" aria-hidden="true" />
              {opening ? "Opening…" : "Open PDF"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setGetApp("save")}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-3 font-montserrat text-sm font-semibold text-gray-800 hover:border-primary hover:text-primary"
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            Save
          </button>
          <button
            type="button"
            onClick={() => setGetApp("download")}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-3 font-montserrat text-sm font-semibold text-gray-800 hover:border-primary hover:text-primary"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download
          </button>
        </div>
        {signedOut && (
          <p className="mt-3 text-sm text-gray-500">
            Free with your Google or Apple account. The same account works in the app.
          </p>
        )}
        {openError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {openError}
          </p>
        )}
      </article>

      <SittingsList paper={paper} />
      <GetAppDialog intent={getApp} paperId={paper.id} onClose={() => setGetApp(null)} />
    </div>
  );
}
