"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, LogIn, UploadCloud } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { getDownloadUrl, listMyUploads, type MyUpload, type PaperStatus } from "@/lib/api-client";
import LogoLoader from "@/components/common/LogoLoader";

const KIND_LABEL = { exam: "Exam", cat: "CAT", other: "Other" } as const;

const PILL: Record<PaperStatus, { label: string; className: string }> = {
  pending: { label: "Pending review", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  approved: { label: "Published", className: "bg-green-50 text-green-800 ring-green-200" },
  rejected: { label: "Not approved", className: "bg-red-50 text-red-800 ring-red-200" },
};

function StatusPill({ status }: { status: PaperStatus }) {
  const p = PILL[status];
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${p.className}`}>
      {p.label}
    </span>
  );
}

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; uploads: MyUpload[] };

export default function MyUploads() {
  const { data: session, isPending } = useSession();
  const [state, setState] = useState<State>({ status: "loading" });
  const [openError, setOpenError] = useState<string | null>(null);

  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    listMyUploads()
      .then(({ uploads }) => !cancelled && setState({ status: "ready", uploads }))
      .catch((e: unknown) => !cancelled && setState({ status: "error", message: e instanceof Error ? e.message : "Couldn't load your uploads" }));
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  // Not in search yet: open the file so the uploader can check it.
  async function openFile(id: string) {
    setOpenError(null);
    const tab = window.open("about:blank", "_blank");
    try {
      const { url } = await getDownloadUrl(id);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.open(url, "_blank", "noopener");
    } catch {
      tab?.close();
      setOpenError("Couldn't open the file. Please try again.");
    }
  }

  if (isPending || (signedIn && state.status === "loading")) {
    return (
      <div className="flex justify-center py-20">
        <LogoLoader size={56} label="Loading your uploads" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-8 text-center shadow-sm">
        <p className="font-montserrat text-lg font-semibold text-black">Sign in to see your uploads</p>
        <Link
          href="/sign-in?redirect=%2Fuploads"
          className="button mt-4 inline-flex items-center gap-2 px-5 py-2.5 font-montserrat font-semibold text-white"
        >
          <LogIn className="h-5 w-5" aria-hidden="true" />
          Sign in
        </Link>
      </div>
    );
  }

  if (state.status === "error") {
    return <p className="rounded-2xl bg-white px-6 py-10 text-center text-gray-500">{state.message}</p>;
  }

  const uploads = state.status === "ready" ? state.uploads : [];
  if (!uploads.length) {
    return (
      <div className="rounded-2xl border border-[#EAECF0] bg-white px-6 py-12 text-center shadow-sm">
        <UploadCloud className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <p className="mt-3 font-montserrat text-lg font-semibold text-black">No uploads yet</p>
        <p className="mx-auto mt-1 max-w-sm text-gray-600">
          Got an exam or CAT that isn&apos;t here? Upload it and help everyone in your course.
        </p>
        <Link
          href="/upload"
          className="button mt-5 inline-flex px-5 py-2.5 font-montserrat font-semibold text-white"
        >
          Upload a paper
        </Link>
      </div>
    );
  }

  const pending = uploads.filter((u) => u.status === "pending").length;

  return (
    <div>
      <p className="mb-3 text-sm text-gray-600">
        {pending
          ? `${pending} waiting for review. Once published, every student can find them in search.`
          : `${uploads.length} ${uploads.length === 1 ? "upload" : "uploads"}.`}
      </p>
      {openError && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {openError}
        </p>
      )}
      <ul className="divide-y divide-[#EAECF0] overflow-hidden rounded-2xl border border-[#EAECF0] bg-white shadow-sm">
        {uploads.map((u) => {
          const meta = [u.sitting, KIND_LABEL[u.kind]].filter(Boolean).join(" · ");
          const body = (
            <>
              <div className="min-w-0 flex-1">
                {u.courseCode && <p className="font-montserrat text-sm font-semibold text-primary">{u.courseCode}</p>}
                <p className="truncate font-medium text-gray-900">{u.courseName}</p>
                <p className="text-sm text-gray-500">{meta}</p>
                {u.status === "rejected" && u.reviewNote && (
                  <p className="mt-1 text-sm text-red-700">{u.reviewNote}</p>
                )}
              </div>
              <StatusPill status={u.status} />
              <ChevronRight className="h-5 w-5 shrink-0 text-gray-300" aria-hidden="true" />
            </>
          );
          const row = "flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-gray-50";
          return (
            <li key={u.id}>
              {u.status === "approved" ? (
                <Link href={`/papers/${u.id}`} className={row}>
                  {body}
                </Link>
              ) : (
                <button type="button" onClick={() => void openFile(u.id)} className={row}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
