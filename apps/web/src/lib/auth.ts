import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { expo } from "@better-auth/expo";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { db } from "./db";
import * as schema from "@/db/schema";
import { WEB_CORS_ORIGINS } from "./web-cors-origins";
import { getAppleProviderConfig, installAppleTokenDiagnostics } from "./apple";
import { REVIEWER_EMAIL, REVIEWER_NAME, isReviewerLoginEnabled } from "./settings";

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

/**
 * "Reviewer login": signs in the shared review account with one tap. Only works
 * while an admin has the switch on (admin -> Settings); otherwise it is a 403.
 */
const reviewerLogin = {
  id: "reviewer-login",
  endpoints: {
    reviewerLogin: createAuthEndpoint("/reviewer-login", { method: "POST" }, async (ctx) => {
      if (!(await isReviewerLoginEnabled())) {
        throw new APIError("FORBIDDEN", { message: "Reviewer login is not available." });
      }
      const adapter = ctx.context.internalAdapter;
      const existing = await adapter.findUserByEmail(REVIEWER_EMAIL);
      const reviewer =
        existing?.user ??
        (await adapter.createUser(
          { email: REVIEWER_EMAIL, name: REVIEWER_NAME, emailVerified: true },
          { method: "reviewer" },
        ));
      const session = await adapter.createSession(reviewer.id);
      if (!session) {
        throw new APIError("INTERNAL_SERVER_ERROR", { message: "Couldn't start a session." });
      }
      await setSessionCookie(ctx, { session, user: reviewer });
      return ctx.json({ token: session.token });
    }),
  },
};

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
  plugins: [expo(), reviewerLogin],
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
