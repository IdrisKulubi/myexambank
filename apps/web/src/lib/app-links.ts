/**
 * Where the mobile app lives. Store URLs come from env so they can be filled in once the
 * listings are live; any that are unset simply don't render a badge.
 *   NEXT_PUBLIC_IOS_APP_URL      e.g. https://apps.apple.com/app/id0000000000
 *   NEXT_PUBLIC_ANDROID_APP_URL  e.g. https://play.google.com/store/apps/details?id=com.myexamhub.app
 */
export const IOS_APP_URL = process.env.NEXT_PUBLIC_IOS_APP_URL || null;
export const ANDROID_APP_URL = process.env.NEXT_PUBLIC_ANDROID_APP_URL || null;

/** Custom scheme from apps/native/app.json ("scheme": "myexambank"). */
const APP_SCHEME = "myexambank";

/** Deep link into the native app, e.g. appLink("/papers/<id>") → myexambank://papers/<id>. */
export function appLink(path = "/"): string {
  return `${APP_SCHEME}://${path.replace(/^\/+/, "")}`;
}

export type MobileOS = "ios" | "android" | null;

/** Client-only: which phone OS this browser is on, or null on desktop. */
export function detectMobileOS(): MobileOS {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  // iPadOS reports as Mac; touch support tells them apart.
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return null;
}

/** Numeric App Store id from IOS_APP_URL (".../id1234567890"), for the Safari Smart App Banner. */
export const IOS_APP_ID = IOS_APP_URL?.match(/id(\d{6,})/)?.[1] ?? null;

/** Android package id from ANDROID_APP_URL ("...?id=com.example.app"). */
export const ANDROID_PACKAGE = (() => {
  if (!ANDROID_APP_URL) return null;
  try {
    return new URL(ANDROID_APP_URL).searchParams.get("id");
  } catch {
    return null;
  }
})();
