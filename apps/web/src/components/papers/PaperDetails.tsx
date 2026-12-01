"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, FileText } from "lucide-react";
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

type Load<T> =
  | { status: "loading" }
  | { status: "error"; message: string; notFound?: boolean }
  | { status: "ready"; data: T };

function SittingsList({ paper }: { paper: Paper }) {
  const code = paper.courseCode;
  const [state, setState] = useState<Load<Paper[]>>({ status: "loading" });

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

  return (
    <section className="mt-10">
      <h2 className="mb-3 font-montserrat text-lg font-semibold text-gray-900">
        All sittings of {code}
      </h2>
      <div className="overflow-hidden rounded-xl border border-[#EAECF0] bg-white shadow-sm">
        {state.status === "loading" ? (
          <div className="flex justify-center px-6 py-8">
            <LogoLoader size={40} label="Loading sittings" />
          </div>
        ) : state.status === "error" ? (
          <p className="px-6 py-8 text-center text-gray-500">{state.message}</p>
        ) : state.data.length === 0 ? (
          <p className="px-6 py-8 text-center text-gray-500">
            No other sittings found.
          </p>
        ) : (
          <ul className="divide-y divide-[#EAECF0]">
            {state.data.map((p) => (
              <PaperRow key={p.id} paper={p} highlight={p.id === paper.id} />
            ))}
          </ul>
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

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={openPdf}
            disabled={opening}
            className="button inline-flex items-center gap-2 px-6 py-3 font-montserrat text-base font-semibold text-white disabled:opacity-60"
          >
            <ExternalLink className="h-5 w-5" aria-hidden="true" />
            {opening ? "Opening…" : "Open PDF"}
          </button>
          {openError && (
            <p role="alert" className="text-sm text-red-700">
              {openError}
            </p>
          )}
        </div>
      </article>

      <SittingsList paper={paper} />
    </div>
  );
}
