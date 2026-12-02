/**
 * Small Redis read-through cache (Upstash REST API, plain fetch — no SDK).
 *
 * Fails open: if Redis isn't configured, is slow, or errors, we simply run the
 * database query. So it is safe to deploy before Redis is provisioned, and a
 * Redis outage can never take search down.
 *
 * Env (either naming works; Vercel's Upstash integration sets the KV_* pair):
 *   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 *   KV_REST_API_URL        / KV_REST_API_TOKEN
 */

const REDIS_TIMEOUT_MS = 400;
const KEY_PREFIX = "meh:v1:";

function config(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

async function redisCommand(cmd: (string | number)[]): Promise<unknown> {
  const cfg = config();
  if (!cfg) return null;
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { result?: unknown };
  return json.result ?? null;
}

/**
 * Returns the cached JSON value for `key`, or runs `compute`, stores the result
 * for `ttlSeconds`, and returns it. Never throws because of Redis.
 */
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>,
): Promise<T> {
  const fullKey = KEY_PREFIX + key;

  try {
    const hit = await redisCommand(["GET", fullKey]);
    if (typeof hit === "string") return JSON.parse(hit) as T;
  } catch {
    // Redis unavailable or slow — fall through to the database.
  }

  const value = await compute();

  // Don't make the user wait for the write.
  void redisCommand(["SET", fullKey, JSON.stringify(value), "EX", ttlSeconds]).catch(() => {});

  return value;
}
