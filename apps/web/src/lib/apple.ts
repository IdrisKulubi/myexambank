import { createHash, createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTVerifyGetKey } from "jose";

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

const APPLE_ISSUER = "https://appleid.apple.com";
const appleJwks = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));

/**
 * Verifies a native "Sign in with Apple" identity token. Same checks as Better
 * Auth's built-in verifier (Apple signature via JWKS, issuer, audience, RS256,
 * max age 1h, required claims, 30s clock skew, nonce raw-or-sha256), but it
 * logs WHY a token was rejected — including the token's audience — so a
 * misconfiguration shows up in the server logs instead of a bare "Invalid token".
 * The token itself is never logged.
 */
export async function verifyAppleIdToken(
  token: string,
  audience: string[],
  nonce?: string,
  jwks: JWTVerifyGetKey = appleJwks,
): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: APPLE_ISSUER,
      audience,
      algorithms: ["RS256"],
      maxTokenAge: "1h",
      requiredClaims: ["iss", "sub", "aud", "exp", "iat"],
      clockTolerance: 30,
    });
    if (nonce) {
      const claim = payload.nonce;
      const hashed = createHash("sha256").update(nonce).digest("hex");
      if (claim !== nonce && claim !== hashed) {
        console.warn("[auth] Apple id token rejected: nonce does not match.");
        return false;
      }
    }
    return true;
  } catch (err) {
    let tokenAud = "unreadable";
    try {
      tokenAud = JSON.stringify(decodeJwt(token).aud);
    } catch {
      // not a JWT at all
    }
    const reason = (err as { code?: string }).code ?? (err as Error).name ?? "error";
    const hint =
      tokenAud.includes(EXPO_GO_BUNDLE_ID) && !audience.includes(EXPO_GO_BUNDLE_ID)
        ? " This token came from Expo Go: set APPLE_ALLOW_EXPO_GO=true (testing only) or use a build with the real bundle ID."
        : "";
    console.warn(
      `[auth] Apple id token rejected (${reason}): token audience ${tokenAud}, allowed ${JSON.stringify(audience)}.${hint}`,
    );
    return false;
  }
}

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

/**
 * Revokes a user's Apple token, which App Store guideline 5.1.1(v) requires
 * when an account created with Sign in with Apple is deleted. Best effort:
 * returns false (and logs why) instead of throwing, so a failed revoke never
 * blocks the deletion itself. The token is never logged.
 */
export async function revokeAppleToken(
  token: string,
  tokenTypeHint: "refresh_token" | "access_token",
): Promise<boolean> {
  const config = getAppleProviderConfig();
  if (!config) {
    console.warn("[auth] Apple token not revoked: Apple sign-in is not configured.");
    return false;
  }
  try {
    const res = await fetch(`${APPLE_ISSUER}/auth/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        token,
        token_type_hint: tokenTypeHint,
      }),
    });
    if (!res.ok) {
      console.warn(`[auth] Apple token revoke failed with status ${res.status}.`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[auth] Apple token revoke failed (${(err as Error).message}).`);
    return false;
  }
}

const APPLE_TOKEN_URL = `${APPLE_ISSUER}/auth/token`;

/** Redacted summary of a token request: which client / redirect / secret claims were sent. Never the code or signature. */
function describeTokenRequest(body: URLSearchParams): Record<string, unknown> {
  const secret = body.get("client_secret");
  let secretInfo: Record<string, unknown> = { present: false };
  if (secret) {
    try {
      const [h, p] = secret.split(".");
      const header = JSON.parse(Buffer.from(h, "base64url").toString());
      const claims = JSON.parse(Buffer.from(p, "base64url").toString());
      const now = Math.floor(Date.now() / 1000);
      secretInfo = {
        kid: header.kid,
        alg: header.alg,
        iss: claims.iss,
        sub: claims.sub,
        aud: claims.aud,
        ageSeconds: now - claims.iat,
        expiresInSeconds: claims.exp - now,
      };
    } catch {
      secretInfo = { present: true, readable: false };
    }
  }
  return {
    grant_type: body.get("grant_type"),
    client_id: body.get("client_id"),
    redirect_uri: body.get("redirect_uri"),
    has_code: body.has("code"),
    has_code_verifier: body.has("code_verifier"),
    client_secret: secretInfo,
    sub_matches_client_id: secretInfo.sub === body.get("client_id"),
  };
}

let tokenDiagnosticsInstalled = false;

/**
 * Logs a redacted description of any failed request to Apple's token endpoint, so an
 * "invalid_client" from Better Auth shows exactly what was sent (client_id, redirect_uri,
 * PKCE, secret claims). Wraps global fetch once; every other request passes straight through.
 */
export function installAppleTokenDiagnostics(): void {
  if (tokenDiagnosticsInstalled || typeof globalThis.fetch !== "function") return;
  tokenDiagnosticsInstalled = true;
  const original = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await original(input, init);
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const raw = init?.body;
      const body =
        raw instanceof URLSearchParams ? raw : typeof raw === "string" ? new URLSearchParams(raw) : null;
      if (url.startsWith(APPLE_TOKEN_URL) && !res.ok && body) {
        const answer = await res.clone().text();
        console.error(
          `[auth] Apple token request failed (${res.status} ${answer.slice(0, 200)}). Sent: ${JSON.stringify(describeTokenRequest(body))}`,
        );
      }
    } catch {
      // diagnostics must never break sign-in
    }
    return res;
  };
}

export type AppleProviderConfig = {
  clientId: string;
  clientSecret: string;
  appBundleIdentifier: string;
  audience: string[];
  verifyIdToken: (token: string, nonce?: string) => Promise<boolean>;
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

  // A team ID copied from an example signs secrets Apple rejects as "invalid_client" at
  // the very end of sign-in, with nothing else to go on. Say so at startup instead.
  if (["AB12CD34EF", "ABCDE12345", "XXXXXXXXXX", "1234567890"].includes(teamId.toUpperCase())) {
    console.error(
      `[auth] APPLE_TEAM_ID looks like a placeholder (${teamId}); Apple will reject sign-in with invalid_client. Use the Team ID from developer.apple.com (App ID Prefix).`,
    );
  }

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
    process.env.NODE_ENV !== "production" ||
    ["true", "1", "yes"].includes((env("APPLE_ALLOW_EXPO_GO") ?? "").toLowerCase());
  if (allowExpoGo) audience.push(EXPO_GO_BUNDLE_ID);

  console.info(
    `[auth] Apple sign-in enabled (key source: ${process.env.APPLE_PRIVATE_KEY ? "APPLE_PRIVATE_KEY" : "APPLE_PRIVATE_KEY_PATH"}; Expo Go tokens ${allowExpoGo ? "accepted" : "rejected"}).`,
  );

  return {
    clientId,
    clientSecret,
    appBundleIdentifier: bundleId,
    audience,
    verifyIdToken: (token, nonce) => verifyAppleIdToken(token, audience, nonce),
  };
}
