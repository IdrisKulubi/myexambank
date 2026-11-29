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

export const { signIn, signUp, signOut, useSession } = authClient;
