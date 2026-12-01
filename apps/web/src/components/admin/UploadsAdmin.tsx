"use client";

import { useEffect, useState } from "react";
import LogoLoader from "@/components/common/LogoLoader";
import {
  formatBytes,
  getDownloadUrl,
  listAdminUploads,
  reviewUpload,
  type AdminUpload,
  type UploadStatus,
} from "@/lib/api-client";

const TABS: { value: UploadStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const STATUS_PILL: Record<UploadStatus, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-green-50 text-green-800 ring-green-200",
  rejected: "bg-gray-100 text-gray-600 ring-gray-200",
};

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; uploads: AdminUpload[] };

export default function UploadsAdmin() {
  const [tab, setTab] = useState<UploadStatus>("pending");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listAdminUploads(tab)
      .then(({ uploads }) => !cancelled && setState({ kind: "ready", uploads }))
      .catch((e: unknown) => {
        if (!cancelled) setState({ kind: "error", message: e instanceof Error ? e.message : "Couldn't load uploads" });
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  async function open(id: string) {
    setActionError(null);
    try {
      const { url } = await getDownloadUrl(id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't open the file");
    }
  }

  async function decide(id: string, action: "approve" | "reject") {
    setBusyId(id);
    setActionError(null);
    try {
      await reviewUpload(id, { action, note: action === "reject" ? note.trim() || null : null });
      setState((s) => (s.kind === "ready" ? { kind: "ready", uploads: s.uploads.filter((u) => u.id !== id) } : s));
      setRejecting(null);
      setNote("");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div role="tablist" aria-label="Upload status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            type="button"
            onClick={() => {
              if (t.value === tab) return;
              setState({ kind: "loading" });
              setRejecting(null);
              setTab(t.value);
            }}
            className={`rounded-full px-4 py-1.5 font-montserrat text-sm font-semibold ring-1 ring-inset ${
              tab === t.value
                ? "bg-primary text-white ring-primary"
                : "bg-white text-gray-700 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionError && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          {actionError}
        </p>
      )}

      <div className="mt-6">
        {state.kind === "loading" ? (
          <div className="flex justify-center py-16">
            <LogoLoader size={48} label="Loading uploads" />
          </div>
        ) : state.kind === "error" ? (
          <p className="rounded-2xl bg-white px-6 py-10 text-center text-gray-500">{state.message}</p>
        ) : state.uploads.length === 0 ? (
          <p className="rounded-2xl border border-[#EAECF0] bg-white px-6 py-12 text-center text-gray-500">
            Nothing here.
          </p>
        ) : (
          <ul className="space-y-4">
            {state.uploads.map((u) => (
              <li key={u.id} className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-montserrat font-semibold text-black">{u.title}</p>
                    <p className="mt-1 text-sm text-gray-600">
                      {[u.courseName, u.sitting, u.kind.toUpperCase(), formatBytes(u.sizeBytes)].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-sm text-gray-400">
                      {u.uploader ? `${u.uploader.name ? `${u.uploader.name} · ` : ""}${u.uploader.email}` : "Unknown uploader"}
                      {" · "}
                      {new Date(u.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${STATUS_PILL[u.status]}`}
                  >
                    {u.status}
                  </span>
                </div>

                {u.reviewNote && (
                  <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
                    <span className="font-semibold text-gray-700">Note: </span>
                    {u.reviewNote}
                  </p>
                )}

                {rejecting === u.id && (
                  <div className="mt-4">
                    <label className="text-sm font-medium text-gray-700" htmlFor={`note-${u.id}`}>
                      Reason shown to the student (optional)
                    </label>
                    <textarea
                      id={`note-${u.id}`}
                      value={note}
                      maxLength={500}
                      onChange={(e) => setNote(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                      placeholder="e.g. Photos are too blurry to read"
                    />
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void open(u.id)}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Open file
                  </button>
                  {u.status !== "approved" && (
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => void decide(u.id, "approve")}
                      className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  {u.status !== "rejected" &&
                    (rejecting === u.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => void decide(u.id, "reject")}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          Confirm reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejecting(null);
                            setNote("");
                          }}
                          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRejecting(u.id);
                          setNote("");
                        }}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                      >
                        Reject
                      </button>
                    ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
