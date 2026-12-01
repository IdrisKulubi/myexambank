import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

if (!API_URL && __DEV__) {
  console.warn(
    "[auth] EXPO_PUBLIC_API_URL is not set. Add it to apps/native/.env.local (see .env.example).",
  );
}

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    expoClient({
      // MUST match app.json "expo.scheme" (Android intent filters are case-sensitive)
      scheme: "myexambank",
      storagePrefix: "myexambank",
      storage: SecureStore,
    }),
  ],
});

export const { signIn, signUp, useSession } = authClient;

const STORAGE_PREFIX = "myexambank";

/**
 * Sign out that also works with no internet. The normal call only clears the
 * phone's copy of the session after the server answers, so offline it would
 * silently leave the user signed in. We try the server briefly (to revoke the
 * session), then always wipe the local copy.
 */
export async function signOut() {
  try {
    await Promise.race([
      authClient.signOut(),
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
  } catch {
    // offline / already invalid — local wipe below is what matters
  }
  try {
    await SecureStore.setItemAsync(`${STORAGE_PREFIX}_cookie`, "{}");
    await SecureStore.setItemAsync(`${STORAGE_PREFIX}_session_data`, "{}");
  } catch {
    // store unavailable; atom reset below still signs the UI out
  }
  const atom = (authClient as unknown as { $store?: { atoms?: { session?: { get(): object; set(v: object): void } } } })
    .$store?.atoms?.session;
  atom?.set({ ...atom.get(), data: null, error: null, isPending: false });
}
