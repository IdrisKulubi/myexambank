/**
 * Helpers for connection failures (offline, DNS, TLS, blocked by a school or
 * office network). Shared by the API client and the sign-in screen.
 */

/** Shown when we can't reach the server at all. Says what the user can actually do. */
export const NETWORK_BLOCKED_MESSAGE =
  "Can't reach MyExamHub. Your network may be blocking it. Try switching between Wi-Fi and mobile data, then try again.";

const NETWORK_PATTERN =
  /fetch failed|network request failed|tls error|ssl|secure connection|certificate|could not connect|connection (was )?(lost|reset|refused|closed)|timed out|timeout|failed to connect|unable to resolve|not connected to the internet|network connection was lost/i;

/** True when the error text looks like a failure to reach the server (not a server answer). */
export function isNetworkFailureMessage(message: unknown): boolean {
  return typeof message === "string" && NETWORK_PATTERN.test(message);
}

export function isNetworkFailure(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  if ("name" in e && e.name === "NetworkError") return true;
  return "message" in e && isNetworkFailureMessage(e.message);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `fn`, retrying a couple of times when it fails because the connection
 * dropped. Only use for requests that are safe to repeat. Handles both thrown
 * errors and `{ error }` results (Better Auth style).
 */
export async function withNetworkRetry<T>(
  fn: () => Promise<T>,
  { retries = 2, delayMs = 700 }: { retries?: number; delayMs?: number } = {},
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      const result = await fn();
      const err = result && typeof result === "object" && "error" in result ? result.error : null;
      if (err && isNetworkFailure(err) && attempt < retries) {
        attempt += 1;
        await sleep(delayMs * attempt);
        continue;
      }
      return result;
    } catch (e) {
      if (!isNetworkFailure(e) || attempt >= retries) throw e;
      attempt += 1;
      await sleep(delayMs * attempt);
    }
  }
}
