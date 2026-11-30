"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn, useSession } from "@/lib/auth-client";

/*
 * Sign-in: Google or Apple only — one "Continue" covers new and returning users.
 * Design (apple-design skill): restraint (one purpose, two actions), system font
 * with size-specific tracking, instant press feedback (scale on :active, 100ms
 * ease-out), calm motion-safe entrance, reduced-motion respected.
 */

// Apple's web flow only accepts https return URLs on a registered domain, so the
// button is shown only when the app is served over https (i.e. deployed).
const APPLE_WEB_ENABLED = (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://");

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Sign-in was cancelled.",
  account_not_linked:
    "That email is already registered with a different sign-in method. Try the other option.",
};

/** Only allow same-site relative paths as post-sign-in destinations. */
function safeRedirect(path: string | undefined): string {
  if (path && path.startsWith("/") && !path.startsWith("//")) return path;
  return "/papers";
}

function AppleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 384 512" className="h-[19px] w-[19px] -translate-y-px" fill="currentColor">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

function Spinner({ light }: { light?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`h-5 w-5 animate-spin rounded-full border-2 ${
        light ? "border-white/30 border-t-white" : "border-black/15 border-t-black/70"
      }`}
    />
  );
}

const SAMPLE_PAPERS = [
  { code: "BCM 2206", name: "Financial Management II", sitting: "May 2026" },
  { code: "CNS 3105", name: "Network Security", sitting: "April 2026" },
  { code: "BEE 3102", name: "Electromagnetic Fields", sitting: "July 2023" },
];

/**
 * Illustrative paper card in an iOS-notification-style stack: one legible card
 * in front, two empty cards peeking out beneath it for depth.
 */
function PaperStack() {
  return (
    <div aria-hidden="true" className="relative h-[92px]">
      {SAMPLE_PAPERS.map((p, i) => {
        const depth = SAMPLE_PAPERS.length - 1 - i; // 0 = front
        return (
          <div
            key={p.code}
            className="absolute inset-x-0 top-0 motion-safe:animate-rise"
            style={{ zIndex: i, animationDelay: `${120 + i * 90}ms` }}
          >
            <div
              className="flex items-center gap-3 rounded-[18px] border border-black/[0.08] bg-white px-4 py-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.07)]"
              style={{
                transform: `translateY(${depth * 10}px) scale(${1 - depth * 0.05})`,
                transformOrigin: "bottom center",
                opacity: depth === 0 ? 1 : 1 - depth * 0.25,
              }}
            >
              <span className={`contents ${depth === 0 ? "" : "invisible"}`}>
              <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold tracking-[0.01em] text-primary">{p.code}</span>
                <span className="block truncate text-[15px] font-semibold text-[#1d1d1f]">{p.name}</span>
              </span>
              <span className="text-[13px] text-[#6e6e73]">{p.sitting}</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const buttonBase =
  "flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[14px] text-[17px] font-semibold tracking-[-0.01em] " +
  "transition-transform duration-100 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary " +
  "disabled:cursor-not-allowed disabled:opacity-55";

export default function SignInForm({
  redirectTo,
  initialError,
}: {
  redirectTo?: string;
  initialError?: string;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const destination = safeRedirect(redirectTo);
  const [loading, setLoading] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState<string | null>(
    initialError ? (ERROR_MESSAGES[initialError] ?? "Sign-in didn't finish. Please try again.") : null,
  );

  // Already signed in: go straight on.
  useEffect(() => {
    if (session) router.replace(destination);
  }, [session, router, destination]);

  async function handleSocial(provider: "google" | "apple") {
    const label = provider === "google" ? "Google" : "Apple";
    setError(null);
    setLoading(provider);
    try {
      const result = await signIn.social({
        provider,
        callbackURL: destination,
        errorCallbackURL: "/sign-in",
      });
      if (result?.error) {
        setError(result.error.message || `${label} sign-in is unavailable right now.`);
        setLoading(null);
      }
      // On success the browser navigates to the provider.
    } catch {
      setError(`Couldn't start ${label} sign-in. Check your connection.`);
      setLoading(null);
    }
  }

  return (
    <div className="w-full max-w-[400px] font-system">
      <PaperStack />

      <div className="mt-10 motion-safe:animate-rise" style={{ animationDelay: "380ms" }}>
        <h1 className="text-[34px] font-bold leading-[1.12] tracking-[-0.022em] text-[#1d1d1f] sm:text-[40px]">
          Every past paper.
          <br />
          One search.
        </h1>
        <p className="mt-3 text-[17px] leading-[1.45] tracking-[-0.01em] text-[#6e6e73]">
          Find past exams and CATs by course code or name, and open them in seconds.
        </p>
      </div>

      <div className="mt-8 space-y-3 motion-safe:animate-rise" style={{ animationDelay: "480ms" }}>
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#fdecea] px-3.5 py-3 text-[14px] leading-snug text-[#8a1c12]">
            <svg viewBox="0 0 24 24" className="mt-px h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => handleSocial("google")}
          disabled={loading !== null}
          className={`${buttonBase} border border-black/[0.12] bg-white text-[#1d1d1f] hover:bg-[#f5f5f7]`}
        >
          {loading === "google" ? <Spinner /> : <GoogleIcon />}
          {loading === "google" ? "Opening Google…" : "Continue with Google"}
        </button>

        {APPLE_WEB_ENABLED && (
          <button
            type="button"
            onClick={() => handleSocial("apple")}
            disabled={loading !== null}
            className={`${buttonBase} bg-black text-white hover:bg-[#1d1d1f]`}
          >
            {loading === "apple" ? <Spinner light /> : <AppleIcon />}
            {loading === "apple" ? "Opening Apple…" : "Continue with Apple"}
          </button>
        )}

        <p className="pt-1 text-center text-[13px] leading-[1.4] text-[#6e6e73]">
          New here? Continuing creates your account. We only use your name and email to sign you in.
        </p>
      </div>
    </div>
  );
}
