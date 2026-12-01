"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogIn } from "lucide-react";
import LogoLoader from "@/components/common/LogoLoader";
import { useSession } from "@/lib/auth-client";
import {
  ApiError,
  listFeatureRequests,
  setFeatureRequestStatus,
  type FeatureRequest,
  type FeatureRequestStatus,
} from "@/lib/api-client";

const TABS: { value: FeatureRequestStatus | "all"; label: string }[] = [
  { value: "new", label: "New" },
  { value: "planned", label: "Planned" },
  { value: "done", label: "Done" },
  { value: "dismissed", label: "Dismissed" },
  { value: "all", label: "All" },
];

const SOURCE_LABEL = { web: "Web", ios: "iOS app", android: "Android app" } as const;

const STATUS_PILL: Record<FeatureRequestStatus, string> = {
  new: "bg-blue-50 text-blue-800 ring-blue-200",
  planned: "bg-amber-50 text-amber-800 ring-amber-200",
  done: "bg-green-50 text-green-800 ring-green-200",
  dismissed: "bg-gray-100 text-gray-600 ring-gray-200",
};

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string; status?: number }
  | { kind: "ready"; requests: FeatureRequest[] };

export default function FeatureRequestsAdmin() {
  const { data: session, isPending } = useSession();
  const [tab, setTab] = useState<FeatureRequestStatus | "all">("new");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busyId, setBusyId] = useState<string | null>(null);

  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    listFeatureRequests(tab)
      .then(({ requests }) => !cancelled && setState({ kind: "ready", requests }))
      .catch((e: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message: e instanceof Error ? e.message : "Couldn't load requests",
          status: e instanceof ApiError ? e.status : undefined,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, tab]);

  async function move(id: string, status: FeatureRequestStatus) {
    setBusyId(id);
    try {
      await setFeatureRequestStatus(id, status);
      setState((s) => {
        if (s.kind !== "ready") return s;
        // Drop it from this tab, or update it in place on "All".
        const requests =
          tab === "all"
            ? s.requests.map((r) => (r.id === id ? { ...r, status } : r))
            : s.requests.filter((r) => r.id !== id);
        return { kind: "ready", requests };
      });
    } catch {
      // leave the row as it was; the admin can retry
    } finally {
      setBusyId(null);
    }
  }

  if (isPending) {
    return (
      <div className="flex justify-center py-20">
        <LogoLoader size={56} label="Loading" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-8 text-center shadow-sm">
        <p className="font-montserrat text-lg font-semibold text-black">Sign in to continue</p>
        <Link
          href="/sign-in?redirect=%2Fadmin%2Frequests"
          className="button mt-4 inline-flex items-center gap-2 px-5 py-2.5 font-montserrat font-semibold text-white"
        >
          <LogIn className="h-5 w-5" aria-hidden="true" />
          Sign in
        </Link>
      </div>
    );
  }

  if (state.kind === "error" && state.status === 403) {
    return <p className="rounded-2xl bg-white px-6 py-10 text-center text-gray-600">This page is for admins only.</p>;
  }

  return (
    <div>
      <div role="tablist" aria-label="Request status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            type="button"
            onClick={() => {
              if (t.value === tab) return;
              setState({ kind: "loading" });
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

      <div className="mt-6">
        {state.kind === "loading" ? (
          <div className="flex justify-center py-16">
            <LogoLoader size={48} label="Loading requests" />
          </div>
        ) : state.kind === "error" ? (
          <p className="rounded-2xl bg-white px-6 py-10 text-center text-gray-500">{state.message}</p>
        ) : state.requests.length === 0 ? (
          <p className="rounded-2xl border border-[#EAECF0] bg-white px-6 py-12 text-center text-gray-500">
            Nothing here yet.
          </p>
        ) : (
          <ul className="space-y-4">
            {state.requests.map((r) => (
              <li key={r.id} className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <a href={`mailto:${r.email}`} className="font-semibold text-primary hover:underline">
                    {r.email}
                  </a>
                  {r.name && <span className="text-gray-600">{r.name}</span>}
                  <span className="text-gray-400">
                    {SOURCE_LABEL[r.source]}
                    {r.appVersion ? ` ${r.appVersion}` : ""} · {new Date(r.createdAt).toLocaleString()}
                  </span>
                  <span
                    className={`ml-auto rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${STATUS_PILL[r.status]}`}
                  >
                    {r.status}
                  </span>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-gray-900">{r.message}</p>
                {r.experience && (
                  <p className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
                    <span className="font-semibold text-gray-700">Experience: </span>
                    {r.experience}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {(["new", "planned", "done", "dismissed"] as const)
                    .filter((s) => s !== r.status)
                    .map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void move(r.id, s)}
                        className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium capitalize text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        Mark {s}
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
