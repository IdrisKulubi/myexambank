import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * Sign in with Apple config.
 *
 * Apple has no static client secret: it is an ES256 JWT signed with the `.p8`
 * key, valid for at most 6 months. We mint it at server start (serverless
 * instances restart far more often than that), so there is nothing to rotate
 * by hand unless the key itself is revoked.
 *
 * Env:
 *   APPLE_TEAM_ID, APPLE_KEY_ID
 *   APPLE_CLIENT_ID               Services ID (web redirect flow)
 *   APPLE_APP_BUNDLE_IDENTIFIER   iOS bundle ID (native id-token flow)
 *   APPLE_PRIVATE_KEY_PATH        path to AuthKey_XXXX.p8 (local dev), or
 *   APPLE_PRIVATE_KEY             the .p8 contents (hosting; "\n" escapes ok)
 */

const SECRET_TTL_SECONDS = 60 * 60 * 24 * 180; // Apple's max is ~6 months

/** Expo Go signs Apple id-tokens for its own bundle ID, not ours. */
const EXPO_GO_BUNDLE_ID = "host.exp.Exponent";

/**
 * Accepts the .p8 contents however a hosting dashboard stored them: with real
 * newlines, with literal "\n" escapes, wrapped in quotes, or with CRLF endings.
 */
function normalizePem(raw: string): string {
  let pem = raw.trim();
  if (
    (pem.startsWith('"') && pem.endsWith('"')) ||
    (pem.startsWith("'") && pem.endsWith("'"))
  ) {
    pem = pem.slice(1, -1).trim();
  }
  return pem.replace(/\\r\\n|\\n/g, "\n").replace(/\r\n/g, "\n");
}

function readPrivateKey(): string | null {
  const inline = process.env.APPLE_PRIVATE_KEY;
  if (inline) {
    const pem = normalizePem(inline);
    if (!pem.includes("BEGIN PRIVATE KEY")) {
      console.error(
        "[auth] APPLE_PRIVATE_KEY must be the full .p8 contents including the -----BEGIN PRIVATE KEY----- and -----END PRIVATE KEY----- lines; Apple sign-in disabled.",
      );
      return null;
    }
    return pem;
  }
  const path = process.env.APPLE_PRIVATE_KEY_PATH;
  if (!path) return null;
  try {
    return readFileSync(path, "utf8");
  } catch (err) {
    console.error(
      `[auth] Could not read APPLE_PRIVATE_KEY_PATH (${(err as Error).message}); Apple sign-in disabled.`,
    );
    return null;
  }
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/** ES256 JWT used as Apple's OAuth client_secret. */
export function createAppleClientSecret(opts: {
  teamId: string;
  keyId: string;
  clientId: string;
  privateKey: string;
  now?: number;
}): string {
  const iat = Math.floor((opts.now ?? Date.now()) / 1000);
  const header = { alg: "ES256", kid: opts.keyId, typ: "JWT" };
  const payload = {
    iss: opts.teamId,
    iat,
    exp: iat + SECRET_TTL_SECONDS,
    aud: "https://appleid.apple.com",
    sub: opts.clientId,
  };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`;
  const signature = sign("sha256", Buffer.from(signingInput), {
    key: createPrivateKey(opts.privateKey),
    dsaEncoding: "ieee-p1363", // JWS wants raw r||s, not DER
  });
  return `${signingInput}.${base64url(signature)}`;
}

export type AppleProviderConfig = {
  clientId: string;
  clientSecret: string;
  appBundleIdentifier: string;
  audience: string[];
};

/** Returns the Better Auth `apple` provider options, or null when not configured. */
export function getAppleProviderConfig(): AppleProviderConfig | null {
  const env = (name: string) => process.env[name]?.trim().replace(/^["']|["']$/g, "") || undefined;
  const teamId = env("APPLE_TEAM_ID");
  const keyId = env("APPLE_KEY_ID");
  const clientId = env("APPLE_CLIENT_ID");
  const bundleId = env("APPLE_APP_BUNDLE_IDENTIFIER");
  const hasKey = !!(process.env.APPLE_PRIVATE_KEY || process.env.APPLE_PRIVATE_KEY_PATH);

  const missing = [
    !teamId && "APPLE_TEAM_ID",
    !keyId && "APPLE_KEY_ID",
    !clientId && "APPLE_CLIENT_ID",
    !bundleId && "APPLE_APP_BUNDLE_IDENTIFIER",
    !hasKey && "APPLE_PRIVATE_KEY (or APPLE_PRIVATE_KEY_PATH locally)",
  ].filter(Boolean);
  if (missing.length === 5) return null; // Apple not set up at all: stay quiet
  if (missing.length) {
    console.error(`[auth] Apple sign-in disabled: missing ${missing.join(", ")}.`);
    return null;
  }
  if (!teamId || !keyId || !clientId || !bundleId) return null; // narrows types

  const privateKey = readPrivateKey();
  if (!privateKey) return null;

  let clientSecret: string;
  try {
    clientSecret = createAppleClientSecret({ teamId, keyId, clientId, privateKey });
  } catch (err) {
    console.error(
      `[auth] Invalid Apple private key (${(err as Error).message}); Apple sign-in disabled.`,
    );
    return null;
  }

  // Native iOS tokens carry the app's bundle ID as `aud`; web-flow tokens carry
  // the Services ID. Expo Go signs tokens for ITS bundle ID, so testing Apple
  // sign-in from Expo Go needs that audience too: on by default in development,
  // opt-in in production via APPLE_ALLOW_EXPO_GO=true (remove before launch —
  // it lets any Expo Go project's Apple token sign in here).
  const audience = Array.from(new Set([bundleId, clientId]));
  const allowExpoGo =
    process.env.NODE_ENV !== "production" || env("APPLE_ALLOW_EXPO_GO") === "true";
  if (allowExpoGo) audience.push(EXPO_GO_BUNDLE_ID);

  console.info(
    `[auth] Apple sign-in enabled (key source: ${process.env.APPLE_PRIVATE_KEY ? "APPLE_PRIVATE_KEY" : "APPLE_PRIVATE_KEY_PATH"}; Expo Go tokens ${allowExpoGo ? "accepted" : "rejected"}).`,
  );

  return { clientId, clientSecret, appBundleIdentifier: bundleId, audience };
}
