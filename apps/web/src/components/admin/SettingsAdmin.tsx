"use client";

import { useEffect, useState } from "react";
import LogoLoader from "@/components/common/LogoLoader";
import { ApiError, getAdminSettings, setReviewerLoginEnabled } from "@/lib/api-client";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string; status?: number }
  | { kind: "ready"; reviewerLogin: boolean };

export default function SettingsAdmin() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAdminSettings()
      .then((s) => !cancelled && setState({ kind: "ready", reviewerLogin: s.reviewerLogin }))
      .catch((e: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message: e instanceof Error ? e.message : "Couldn't load settings",
          status: e instanceof ApiError ? e.status : undefined,
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(next: boolean) {
    setSaving(true);
    setSaveError(null);
    try {
      const s = await setReviewerLoginEnabled(next);
      setState({ kind: "ready", reviewerLogin: s.reviewerLogin });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (state.kind === "loading") {
    return (
      <div className="flex justify-center py-16">
        <LogoLoader size={48} label="Loading settings" />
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

  const on = state.reviewerLogin;
  return (
    <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-montserrat text-lg font-semibold text-black">Reviewer login</h2>
          <p className="mt-1 text-sm text-gray-600">
            Shows a &ldquo;Reviewer login&rdquo; button on the sign-in screen so App Store / Play reviewers can enter
            the app with one tap. Switch it on when you submit for review, and off once review is done. Turning it off
            also signs out any open reviewer sessions.
          </p>
          <p className={`mt-3 text-sm font-semibold ${on ? "text-green-700" : "text-gray-500"}`}>
            {on ? "On: the button is visible to everyone" : "Off: the button is hidden"}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Reviewer login"
          disabled={saving}
          onClick={() => void toggle(!on)}
          className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
            on ? "bg-primary" : "bg-gray-300"
          }`}
        >
          <span
            className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
              on ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
      {saveError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {saveError}
        </p>
      )}
    </div>
  );
}
