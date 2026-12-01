import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { expo } from "@better-auth/expo";
import { db } from "./db";
import * as schema from "@/db/schema";
import { WEB_CORS_ORIGINS } from "./web-cors-origins";
import { getAppleProviderConfig, installAppleTokenDiagnostics } from "./apple";

const MOBILE_TRUSTED_ORIGINS = [
  // Mobile app scheme (MUST match app.json "expo.scheme" and expoClient.scheme)
  "myexambank://",
  "myexambank:///",
  "myexambank://*",
  // Expo Go development
  "exp://",
  "exp://*",
  "exp://localhost:8081",
  "exp://localhost:8082",
];

const TRUSTED_ORIGINS = Array.from(
  new Set([
    ...WEB_CORS_ORIGINS,
    ...MOBILE_TRUSTED_ORIGINS,
    // Apple's web flow POSTs the callback from this origin (form_post)
    "https://appleid.apple.com",
  ]),
);

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const appleConfig = getAppleProviderConfig();
// Explains Apple token-exchange failures (e.g. invalid_client) in the logs, redacted.
if (appleConfig) installAppleTokenDiagnostics();

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  // Sign-in is Google / Apple only. Disabled server-side (not just hidden in the
  // UI) so password accounts can't be created by calling the API directly.
  emailAndPassword: {
    enabled: false,
  },
  // Each provider is only enabled when its env vars are present.
  socialProviders: {
    ...(googleClientId && googleClientSecret
      ? { google: { clientId: googleClientId, clientSecret: googleClientSecret } }
      : {}),
    ...(appleConfig ? { apple: appleConfig } : {}),
  },
  plugins: [expo()],
  // Long-lived sessions for the native app (token persisted in SecureStore).
  session: {
    expiresIn: 60 * 60 * 24 * 180, // ~6 months
    updateAge: 60 * 60 * 24, // sliding window: each day of use pushes expiry out again
    // No cookieCache: the native app keeps its own copy of the session (SecureStore),
    // and the server must stay the source of truth for revocation / account deletion.
  },
  advanced: {
    // Cookie max-age follows session.expiresIn; make it explicit that the
    // cookie must outlive the app being closed (the Expo client stores it).
    defaultCookieAttributes: { maxAge: 60 * 60 * 24 * 180 },
  },
  trustedOrigins: TRUSTED_ORIGINS,
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
        // never let clients set their own role at sign-up
        input: false,
      },
    },
  },
});

export type Auth = typeof auth;
