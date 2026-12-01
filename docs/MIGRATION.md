# Migration: Convex + Clerk → own backend (Next.js + Better Auth + Neon)

Goal: no third-party auth or database lock-in. One Next.js app (`apps/web`) is the
backend for **both** web and mobile, exactly like `strath-mobile/backend/strath-backend`
(reference: `C:\Users\Idris Kulubi\Desktop\sidequests\active\smobile\strath-mobile`).

| Concern  | Before            | After                                                       |
| -------- | ----------------- | ----------------------------------------------------------- |
| Auth     | Clerk             | Better Auth (email+password, Google) in `apps/web`          |
| Database | Convex            | Neon Postgres via Drizzle ORM (`DATABASE_URL`)              |
| Files    | R2 via Convex     | R2 via AWS S3 SDK presigned URLs from `apps/web` (same bucket, same keys) |
| Search   | Convex search idx | Postgres full-text (`tsvector` + GIN) + `pg_trgm` for typos |
| Mobile   | Clerk + Convex    | `@better-auth/expo` client + `fetch` with `Authorization: Bearer <session token>` |

`packages/backend` (Convex) and every `@clerk/*` / `convex` dependency are deleted.

## Workstreams (run in parallel — never edit another stream's files)

### A. Backend API — owns `apps/web/src/lib/**` (except `auth-client.ts`, `api-client.ts`, `utils.ts`), `apps/web/src/db/**`, `apps/web/src/app/api/**`, `apps/web/src/proxy.ts`, `apps/web/drizzle/**`, `apps/web/drizzle.config.ts`, `apps/web/scripts/**`
- `src/lib/db.ts`: Neon HTTP + Drizzle, lazy Proxy (copy reference `src/lib/db.ts`).
- `src/db/schema.ts`: Better Auth tables `user` (+ `role` text default `'user'`), `session`, `account`, `verification` (copy reference shapes) **plus** `papers` (below).
- `src/lib/auth.ts`: `betterAuth({ drizzleAdapter(db,{provider:"pg",schema}), emailAndPassword:{enabled:true}, socialProviders.google (only if env set), plugins:[expo()], trustedOrigins, session 90d })`. Mobile scheme is **`myexambank`**; also trust `exp://` dev origins and `NEXT_PUBLIC_APP_URL`.
- `src/lib/session.ts`: `getSession(req)` = Better Auth cookie session, else Bearer token looked up in `session.token` (copy reference `getSessionWithBearerFallback`, incl. `split(".")[0]`).
- `src/lib/r2.ts`: S3 client for R2 from `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`; `getDownloadUrl(key)` (1h), `getUploadUrl(key, contentType)` (15 min).
- `src/app/api/auth/[...all]/route.ts`: `toNextJsHandler(auth)` with CORS (copy reference).
- `src/proxy.ts`: replaces Clerk middleware; `/api/papers*`, `/api/me`, `/api/uploads*` need cookie **or** Bearer (route handlers do real validation). Next 16 uses `proxy.ts` (not `middleware.ts`).
- API routes per the contract below, validated with `zod`.
- Migrations with `drizzle-kit` into `apps/web/drizzle/`; one SQL migration adds `pg_trgm`, the generated `search` tsvector column and GIN indexes.
- `scripts/import-papers.ts` (run with `tsx`): reads `../../data/papers.jsonl` (15,848 rows, fields: title, courseName, kind, r2Key, fileName, sizeBytes, source, sourceId, searchText, coursePrefix?, courseCode?, year?, month?, sitting?, sourceUrl?) and upserts into `papers` by `source_id` in batches of 500. Idempotent.

### B. Mobile — owns everything under `apps/native/**`
- Remove `@clerk/clerk-expo`, `@packages/backend`, `convex`, `ConvexClientProvider.tsx`, notes screens/routes.
- `src/lib/auth-client.ts`: copy reference `lib/auth-client.ts` (`createAuthClient` + `expoClient({ scheme:"myexambank", storagePrefix:"myexambank", storage: SecureStore })`), `baseURL = EXPO_PUBLIC_API_URL`.
- `src/lib/api.ts`: `apiFetch(path, init)` adding `Authorization: Bearer <token>` (token = `authClient.getCookie()` session token, or stored session token; strip after first `.` like reference `auth-helpers.ts`). Typed functions for every endpoint in the contract.
- `@tanstack/react-query` for caching; `QueryClientProvider` in root layout.
- `(auth)/sign-in.tsx`: email + password sign in / sign up toggle, plus "Continue with Google" (`authClient.signIn.social({ provider:"google", callbackURL:"/" })`).
- `(app)/_layout.tsx` gate uses `authClient.useSession()`.
- Port `PapersSearchScreen` + `PaperScreen` from Convex hooks to react-query + `src/lib/api.ts`; keep UI. Infinite list for recent papers (cursor).
- `app.json`: `scheme` → `myexambank`, `name`/`slug` → `MyExamHub`.
- Env: `EXPO_PUBLIC_API_URL` (dev: `http://<laptop LAN IP>:3000` — Expo Go on a phone cannot reach `localhost`).

### C. Web UI — owns `apps/web/src/app/**` **except** `src/app/api/**`, plus `apps/web/src/components/**`
- Remove Clerk/Convex providers, `ConvexClientProvider.tsx`, notes pages/components.
- **C owns `apps/web/src/lib/auth-client.ts`** (Better Auth React client, `baseURL` = `NEXT_PUBLIC_APP_URL` or same-origin) and `apps/web/src/lib/api-client.ts` (typed fetch helpers for the contract). A must not create these two files.
- Pages: `/` landing (keep existing home components, retarget copy to the exam bank), `/sign-in` (email/password + Google), `/papers` (search + list, calls the API with cookies), `/papers/[id]` (details + other sittings + Open button calling download endpoint). Header `UserNav` uses `useSession` + `signOut`.

### D. Orchestrator (main session)
- Installs all dependencies **once, before** A/B/C start (concurrent `pnpm` runs corrupt `node_modules` on Windows). Streams must **not** run `pnpm add/install`; if a dependency is missing, report it.
- Deletes `packages/backend`, updates root scripts/README, env templates, final typecheck/build, runs the import.

## API contract (shared by A, B, C)

All JSON. Auth = Better Auth cookie (web) **or** `Authorization: Bearer <session token>` (mobile). Unauthenticated → `401 {"error":"Unauthorized"}`.
Exception: the four `GET /api/papers…` read routes below are **public** (paper metadata only), so the web paper pages work for search engines and shared links. The PDF itself (`POST /api/papers/:id/download`) still needs a session.

```ts
type Paper = {
  id: string;            // uuid
  title: string;         // "BEE 3102 - Electromagnetic fields"
  courseCode: string | null;   // "BEE 3102"
  coursePrefix: string | null; // "BEE"
  courseName: string;
  year: number | null;
  month: string | null;
  sitting: string | null;      // "July 2023"
  kind: "exam" | "cat" | "other";
  fileName: string;
  sizeBytes: number;
  source: "su_plus" | "upload";
  createdAt: string;     // ISO
};
type Me = { id: string; name: string; email: string; image: string | null; role: "user" | "uploader" | "admin" };
```

| Method | Path | Query / body | Response |
| ------ | ---- | ------------ | -------- |
| GET | `/api/me` | – | `{ user: Me }` |
| GET | `/api/papers` | `?cursor=<opaque>&limit=30` (newest year first) | `{ papers: Paper[], nextCursor: string \| null }` |
| GET | `/api/papers/search` | `?q=&prefix=&year=&kind=&limit=50` (`q` required) | `{ papers: Paper[] }` ranked |
| GET | `/api/papers/by-course` | `?code=BEE%203102` | `{ papers: Paper[] }` newest first, max 100 |
| GET | `/api/papers/:id` | – | `{ paper: Paper }` or 404 |
| POST | `/api/papers/:id/download` | – | `{ url: string, expiresIn: 3600 }` |
| POST | `/api/uploads/presign` | `{ fileName, contentType }` (any signed-in user; PDF, Word, JPEG, PNG) | `{ url, key }` (PUT the file to `url`) |
| POST | `/api/uploads` | `{ key, fileName, courseCode, courseName, year, month?, kind }` **or** `{ pages: key[] (JPEG/PNG, ≤30), courseCode, … }` → photos joined into one PDF | `{ paper: Paper, status, reviewNote }` |
| GET | `/api/uploads/mine` | – | `{ uploads: (Paper & { status, reviewNote })[] }` newest first |
| GET | `/api/admin/uploads` | `?status=pending\|approved\|rejected` (admin) | `{ uploads: [...] }` with `uploader` |
| PATCH | `/api/admin/uploads/:id` | `{ action: "approve"\|"reject", note?, edits? }` (admin) | `{ upload }` |

**Review:** papers have `status` `pending | approved | rejected`. Student uploads start `pending`; admin/uploader uploads are `approved` at once. Only `approved` papers appear in list, search, by-course and saved; a non-approved paper's `GET /:id` and download work only for its uploader and admins (404 otherwise).

`r2Key` is never sent to clients.

## `papers` table

```
id uuid pk default gen_random_uuid()
title text not null
course_code text, course_prefix text, course_name text not null
year int, month text, sitting text
kind text not null default 'exam'   -- exam | cat | other
r2_key text not null unique
file_name text not null, size_bytes int not null
source text not null                -- su_plus | upload
source_id text unique, source_url text
uploaded_by text references "user"(id)
search_text text not null
search tsvector generated always as (to_tsvector('simple', search_text)) stored
created_at timestamptz not null default now()
indexes: gin(search), gin(search_text gin_trgm_ops), (course_code, year desc), (year desc, id)
```

Search: `websearch_to_tsquery('simple', q)` ranked by `ts_rank`, falling back to / blended with trigram similarity on `search_text` so "BEE3102", "electromagnetc" and partial codes still match.

## Environment

`apps/web/.env.local`: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (`http://localhost:3000` in dev), `NEXT_PUBLIC_APP_URL`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (optional), `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
`apps/native/.env.local`: `EXPO_PUBLIC_API_URL`.
