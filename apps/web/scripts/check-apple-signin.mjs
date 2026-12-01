#!/usr/bin/env node
/**
 * Checks Sign in with Apple server credentials without signing in.
 *
 * Builds the same client_secret JWT the app mints (lib/apple.ts) and sends Apple's
 * token endpoint a fake code. Apple answers:
 *   invalid_grant   → client, key and signature accepted (only the fake code was rejected) ✅
 *                     Apple does NOT verify the team ID before rejecting a fake code, so the
 *                     script also flags placeholder IDs and asks you to compare the team ID.
 *   invalid_client  → client_id / team / key don't match what Apple has        ❌
 * Secrets are never printed: IDs are masked, the key and JWT are not shown.
 *
 *   node scripts/check-apple-signin.mjs                 # uses .env.local
 *   node scripts/check-apple-signin.mjs .env.production.local
 */
import { readFileSync, existsSync } from "node:fs";
import { createPrivateKey, sign } from "node:crypto";
import dotenv from "dotenv";

const envFile = process.argv[2] ?? ".env.local";
if (!existsSync(envFile)) {
  console.error(`No ${envFile} here. Run from apps/web, or pass the env file path.`);
  process.exit(1);
}
const env = dotenv.parse(readFileSync(envFile));
const get = (n) => env[n]?.trim().replace(/^["']|["']$/g, "") || undefined;
const mask = (v) => (v ? `${v.slice(0, 3)}…${v.slice(-3)}` : "MISSING");

const teamId = get("APPLE_TEAM_ID");
const keyId = get("APPLE_KEY_ID");
const clientId = get("APPLE_CLIENT_ID");
const bundleId = get("APPLE_APP_BUNDLE_IDENTIFIER");

// Values copied from docs/examples rather than the developer portal.
const PLACEHOLDERS = ["AB12CD34EF", "ABCDE12345", "XXXXXXXXXX", "1234567890", "ABC123DEFG"];
for (const [name, v] of [["APPLE_TEAM_ID", teamId], ["APPLE_KEY_ID", keyId]]) {
  if (v && PLACEHOLDERS.includes(v.toUpperCase())) {
    console.log(`❌ ${name} is a placeholder (${v}). Copy the real value from developer.apple.com.`);
  }
}
console.log(`env file  : ${envFile}`);
console.log(`team id   : ${mask(teamId)} ${/^[A-Z0-9]{10}$/.test(teamId ?? "") ? "" : "⚠ should be 10 upper-case letters/digits"}`);
console.log(`key id    : ${mask(keyId)} ${/^[A-Z0-9]{10}$/.test(keyId ?? "") ? "" : "⚠ should be 10 upper-case letters/digits"}`);
console.log(`client id : ${clientId ?? "MISSING"}${clientId && clientId === bundleId ? "  ⚠ same as the bundle ID; web sign-in needs a Services ID" : ""}`);
console.log(`bundle id : ${bundleId ?? "MISSING"}`);

let pem = env.APPLE_PRIVATE_KEY;
if (!pem && env.APPLE_PRIVATE_KEY_PATH) {
  const fileKid = env.APPLE_PRIVATE_KEY_PATH.match(/AuthKey_([A-Z0-9]+)\.p8/)?.[1];
  if (fileKid && fileKid !== keyId) console.log(`⚠ key file is AuthKey_${fileKid}.p8 but APPLE_KEY_ID is ${mask(keyId)}`);
  pem = readFileSync(env.APPLE_PRIVATE_KEY_PATH, "utf8");
}
if (!teamId || !keyId || !clientId || !pem) {
  console.error("\n❌ Missing Apple settings; Apple sign-in is disabled with this env.");
  process.exit(1);
}
pem = pem.trim().replace(/^["']|["']$/g, "").replace(/\\r\\n|\\n/g, "\n").replace(/\r\n/g, "\n");

let key;
try {
  key = createPrivateKey(pem);
} catch (e) {
  console.error(`\n❌ The private key can't be read (${e.message}). Paste the whole .p8 file, BEGIN/END lines included.`);
  process.exit(1);
}

const b64 = (x) => Buffer.from(x).toString("base64url");
const iat = Math.floor(Date.now() / 1000);
const input = `${b64(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }))}.${b64(
  JSON.stringify({ iss: teamId, iat, exp: iat + 600, aud: "https://appleid.apple.com", sub: clientId }),
)}`;
const secret = `${input}.${b64(sign("sha256", Buffer.from(input), { key, dsaEncoding: "ieee-p1363" }))}`;

const res = await fetch("https://appleid.apple.com/auth/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    client_id: clientId,
    client_secret: secret,
    code: "credential-check-not-a-real-code",
    grant_type: "authorization_code",
  }),
});
const body = await res.json().catch(() => ({}));

if (body.error === "invalid_grant") {
  console.log(`\n✅ Apple accepts the client, key and signature for ${clientId}.
   Apple rejects a fake code before checking the team, so also confirm by eye:
   team id ${teamId} must equal the "App ID Prefix (Team ID)" shown on your App ID in the portal.`);
} else if (body.error === "invalid_client") {
  console.log(`\n❌ Apple rejects these credentials (invalid_client). Check in developer.apple.com:
   • APPLE_TEAM_ID is the Team ID shown top-right in the developer portal (Membership).
   • APPLE_KEY_ID is the Key ID of the .p8 key in APPLE_PRIVATE_KEY, and that key isn't revoked.
   • The key has "Sign in with Apple" enabled and is configured for the same primary App ID
     that the Services ID "${clientId}" is grouped under.
   • "${clientId}" exists as a Services ID with Sign in with Apple enabled, its domain and
     Return URL include https://<your-domain>/api/auth/callback/apple.`);
} else {
  console.log(`\n? Unexpected answer from Apple: ${res.status} ${JSON.stringify(body)}`);
}
