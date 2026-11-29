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

function readPrivateKey(): string | null {
  const inline = process.env.APPLE_PRIVATE_KEY;
  if (inline) return inline.replace(/\\n/g, "\n");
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
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const clientId = process.env.APPLE_CLIENT_ID;
  const bundleId = process.env.APPLE_APP_BUNDLE_IDENTIFIER;
  if (!teamId || !keyId || !clientId || !bundleId) return null;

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

  // Native iOS tokens carry the bundle ID as `aud`; web-flow tokens carry the
  // Services ID. Accept Expo Go's bundle ID only outside production.
  const audience = [bundleId, clientId];
  if (process.env.NODE_ENV !== "production") audience.push(EXPO_GO_BUNDLE_ID);

  return { clientId, clientSecret, appBundleIdentifier: bundleId, audience };
}
