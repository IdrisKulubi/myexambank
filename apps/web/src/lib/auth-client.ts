import { createAuthClient } from "better-auth/react";

// Web auth client. Uses Better Auth cookies against this same Next.js app.
// Falls back to the current origin when NEXT_PUBLIC_APP_URL is not set.
const baseURL =
  process.env.NEXT_PUBLIC_APP_URL ||
  (typeof window !== "undefined" ? window.location.origin : undefined);

export const authClient = createAuthClient(baseURL ? { baseURL } : {});

export const { signIn, signUp, signOut, useSession } = authClient;
