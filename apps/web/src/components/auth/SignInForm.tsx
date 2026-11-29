"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { signIn, signUp, useSession } from "@/lib/auth-client";

type Mode = "sign-in" | "sign-up";

const inputClass =
  "block w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base text-gray-900 shadow-xs placeholder:text-gray-400 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/30";

const labelClass = "mb-1 block text-sm font-medium text-gray-700";

// Apple's web flow only accepts https return URLs on a registered domain, so the
// button is shown only when the app is served over https (i.e. deployed).
const APPLE_WEB_ENABLED = (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://");

function AppleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 384 512" className="h-5 w-5" fill="currentColor">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

export default function SignInForm({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const { data: session } = useSession();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<"email" | "google" | "apple" | null>(null);

  // Already signed in: go straight to the papers.
  useEffect(() => {
    if (session) router.replace("/papers");
  }, [session, router]);

  const isSignUp = mode === "sign-up";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading("email");
    try {
      const result = isSignUp
        ? await signUp.email({
            name: name.trim(),
            email: email.trim(),
            password,
          })
        : await signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(result.error.message || "Something went wrong. Try again.");
        return;
      }
      router.push("/papers");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection.");
    } finally {
      setLoading(null);
    }
  }

  async function handleSocial(provider: "google" | "apple") {
    const label = provider === "google" ? "Google" : "Apple";
    setError(null);
    setLoading(provider);
    try {
      const result = await signIn.social({ provider, callbackURL: "/papers" });
      if (result?.error) {
        setError(result.error.message || `${label} sign-in is unavailable.`);
        setLoading(null);
      }
      // On success the browser is redirected to the provider.
    } catch {
      setError(`Could not start ${label} sign-in.`);
      setLoading(null);
    }
  }

  function toggleMode() {
    setMode(isSignUp ? "sign-in" : "sign-up");
    setError(null);
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#EAECF0] bg-white p-6 shadow-xl sm:p-10">
      <h2 className="font-montserrat text-3xl font-semibold tracking-tight text-black">
        {isSignUp ? "Create your account" : "Welcome back"}
      </h2>
      <p className="mt-2 font-montserrat text-gray-600">
        {isSignUp
          ? "Get every Strathmore past paper in one search."
          : "Sign in to search past exams and CATs."}
      </p>

      <button
        type="button"
        onClick={() => handleSocial("google")}
        disabled={loading !== null}
        className="mt-8 flex w-full items-center justify-center gap-3 rounded-lg border border-gray-300 bg-white px-4 py-2.5 font-montserrat font-medium text-gray-900 shadow-xs transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoogleIcon />
        {loading === "google" ? "Redirecting…" : "Continue with Google"}
      </button>

      {APPLE_WEB_ENABLED ? (
        <button
          type="button"
          onClick={() => handleSocial("apple")}
          disabled={loading !== null}
          className="mt-3 flex w-full items-center justify-center gap-3 rounded-lg bg-black px-4 py-2.5 font-montserrat font-medium text-white shadow-xs transition-colors hover:bg-gray-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <AppleIcon />
          {loading === "apple" ? "Redirecting…" : "Continue with Apple"}
        </button>
      ) : null}

      <div className="my-6 flex items-center gap-3 text-sm text-gray-500">
        <div className="h-px flex-1 bg-gray-200" />
        or
        <div className="h-px flex-1 bg-gray-200" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {isSignUp && (
          <div>
            <label htmlFor="name" className={labelClass}>
              Name
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
          </div>
        )}
        <div>
          <label htmlFor="email" className={labelClass}>
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="password" className={labelClass}>
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          {isSignUp && (
            <p className="mt-1 text-xs text-gray-500">At least 8 characters.</p>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading !== null}
          className="button w-full px-4 py-3 font-montserrat text-lg font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading === "email"
            ? isSignUp
              ? "Creating account…"
              : "Signing in…"
            : isSignUp
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-600">
        {isSignUp ? "Already have an account?" : "New to MyExamBank?"}{" "}
        <button
          type="button"
          onClick={toggleMode}
          className="font-semibold text-primary hover:underline"
        >
          {isSignUp ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
