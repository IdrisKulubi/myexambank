# MyExamHub

Every Strathmore past paper, searchable — on the web and on your phone.

No third-party auth or database: one Next.js app is the backend for both clients,
and we own all the data.

| Piece | Tech |
| ----- | ---- |
| `apps/web` | Next.js 16 — **API + auth backend** for web and mobile, plus the website |
| `apps/native` | Expo SDK 58 (expo-router) mobile app |
| Auth | [Better Auth](https://better-auth.com) (email + password, optional Google) — sessions in our DB |
| Database | Neon Postgres via Drizzle ORM (`apps/web/src/db/schema.ts`, migrations in `apps/web/drizzle/`) |
| Files | Cloudflare R2 (private bucket, 1-hour signed links) |
| Search | Postgres full-text (`tsvector` + GIN) blended with `pg_trgm` for typos / partial codes |

Mobile signs in with `@better-auth/expo` and calls the API with `Authorization: Bearer <session token>`;
the web uses Better Auth cookies. API contract: [`docs/MIGRATION.md`](docs/MIGRATION.md).

## Run it locally

```sh
pnpm install
pnpm api      # backend + website on http://localhost:3000 (also reachable on your LAN)
pnpm native   # Expo dev server (scan the QR code with Expo Go)
```

### Env files (git-ignored)

`apps/web/.env.local`
```
DATABASE_URL=postgresql://...            # Neon connection string
BETTER_AUTH_SECRET=...                   # long random string
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
R2_ENDPOINT=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=...
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...   # optional: enables "Continue with Google"
# Sign in with Apple (optional; required for App Store if Google is offered on iOS)
APPLE_TEAM_ID=... APPLE_KEY_ID=...
APPLE_CLIENT_ID=...                  # Services ID (web flow)
APPLE_APP_BUNDLE_IDENTIFIER=...      # iOS bundle ID (native flow; also in apps/native/app.json)
APPLE_PRIVATE_KEY_PATH=...           # path to AuthKey_XXXX.p8 locally — or, on hosting:
APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
```
The Apple client secret is minted from the `.p8` key at server start (`src/lib/apple.ts`), valid 180 days —
nothing to rotate by hand. Native Apple sign-in in Expo Go is accepted only outside production; the web
Apple button appears only when `NEXT_PUBLIC_APP_URL` is `https://` (Apple rejects localhost).

`apps/native/.env.local`
```
EXPO_PUBLIC_API_URL=http://<your-laptop-LAN-IP>:3000   # phones can't reach "localhost"
```
Your LAN IP changes between networks — run `ipconfig` and update it if the app can't connect.

### Database

```sh
pnpm --filter web-app db:migrate        # apply migrations to DATABASE_URL
pnpm --filter web-app import:papers     # load data/papers.jsonl (idempotent upsert)
pnpm --filter web-app db:studio         # browse data
```
After changing `schema.ts`: `pnpm --filter web-app db:generate`, then `db:migrate`.

### Roles

Everyone signs up as `user`. To let a student-council member upload papers:
```sql
update "user" set role = 'uploader' where email = 'someone@strathmore.edu';
```
(`admin` can upload too.) Uploads: `POST /api/uploads/presign` → PUT file to the returned URL → `POST /api/uploads`.

## Exam-bank data pipeline

Papers come from SU+ (`su-plus.strathmore.edu`, DSpace 7).

1. **Download** (public API, resumable): `python scripts/download_exam_bank.py data/exam-bank`
   → PDFs in `data/exam-bank/papers/`, `manifest.json`. Signed out, SU+ only lists ~550 of the
   ~1,955 ExamsBank courses; the rest were fetched from a signed-in browser session as
   `suplus-batch-NNN.tar` archives and merged with `python scripts/merge_browser_batches.py`
   (Nov 2026 snapshot: 1,955 courses, 16,294 files, 15,848 unique). `data/` is git-ignored.
2. **Upload to R2 + build import file**: `python scripts/upload_to_r2.py data/exam-bank`
   (plain `python`, needs `boto3`; reads `R2_*` from `apps/web/.env.local`; skips objects already
   in the bucket) → `data/papers.jsonl`.
3. **Import into Neon**: `pnpm --filter web-app import:papers`.

## Deploying

Deploy `apps/web` to Vercel (root directory `apps/web`) with the env vars above, setting
`BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` to the production URL. The canonical URL is
`https://www.myexamhub.app` (the bare `myexamhub.app` redirects to `www`). Use the `www` address everywhere:
env vars, Google redirect URI (`/api/auth/callback/google`), Apple Return URL (`/api/auth/callback/apple`),
and the phone app's `EXPO_PUBLIC_API_URL` — mobile `fetch` drops the `Authorization` header when a request
is redirected across origins, so the app must never be pointed at the bare domain. Run `db:migrate` against the
production database before the first deploy. Point the mobile app's `EXPO_PUBLIC_API_URL`
at the production URL for release builds.

## Adding dependencies

On Windows, pnpm can fail with `EPERM`/`ENOENT` when updating packages in place. If that happens,
delete `node_modules` (root and `apps/*`) and run `pnpm install`.
