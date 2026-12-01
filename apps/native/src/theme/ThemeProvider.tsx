import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import { type Colors, type TextStyles, darkColors, lightColors, makeType } from "./ios";

/*
 * Appearance: follows the phone by default ("system"); the user can force
 * Light or Dark from Me → Appearance, and the choice is remembered.
 *
 * The override goes through Appearance.setColorScheme, so not just our own
 * screens but also the native pieces (navigation bars, tab bar, blur
 * materials, alerts, keyboard) switch with it.
 */

export type ThemePreference = "system" | "light" | "dark";

const STORE_KEY = "myexambank_theme_preference";

function isPreference(v: unknown): v is ThemePreference {
  return v === "system" || v === "light" || v === "dark";
}

function applyToSystem(pref: ThemePreference) {
  try {
    Appearance.setColorScheme(pref === "system" ? "unspecified" : pref);
  } catch {
    // very old runtime: our own screens still follow the preference below
  }
}

type ThemeValue = {
  scheme: "light" | "dark";
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  colors: Colors;
  type: TextStyles;
};

const ThemeContext = createContext<ThemeValue | null>(null);

/** Reads the saved preference. Resolves quickly; wrap the app until `ready`. */
export function ThemeProvider({ children }: { children: (ready: boolean) => React.ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>("system");
  const [ready, setReady] = useState(false);
  const system = useColorScheme();

  useEffect(() => {
    let live = true;
    SecureStore.getItemAsync(STORE_KEY)
      .then((v) => {
        if (!live) return;
        if (isPreference(v)) {
          setPref(v);
          applyToSystem(v);
        }
      })
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    applyToSystem(p);
    SecureStore.setItemAsync(STORE_KEY, p).catch(() => undefined);
  }, []);

  // With an override, trust it directly; otherwise the phone decides.
  const scheme: "light" | "dark" = preference === "system" ? (system === "dark" ? "dark" : "light") : preference;

  const value = useMemo<ThemeValue>(() => {
    const colors = scheme === "dark" ? darkColors : lightColors;
    return {
      scheme,
      isDark: scheme === "dark",
      preference,
      setPreference,
      colors,
      type: makeType(colors),
    };
  }, [scheme, preference, setPreference]);

  return <ThemeContext.Provider value={value}>{children(ready)}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error("useTheme must be used inside <ThemeProvider>");
  return v;
}

/**
 * Builds a StyleSheet from the current palette and re-builds it only when the
 * appearance changes. Define the factory at module level:
 *   const makeStyles = (c: Colors, t: TextStyles) => StyleSheet.create({...});
 */
export function useThemedStyles<T>(factory: (c: Colors, t: TextStyles) => T) {
  const { colors, type } = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => factory(colors, type), [colors, type]);
}
