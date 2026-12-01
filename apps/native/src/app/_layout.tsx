import { useCallback, useEffect, useState } from "react";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { Stack, useSegments } from "expo-router";
import { AppState, StatusBar, View } from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isApiError, NetworkError } from "../lib/api";
import { API_URL } from "../lib/auth-client";
import { probeConnection } from "../lib/connectivity";
import { persistQueryCache, restoreQueryCache } from "../lib/offline-cache";
import { ThemeProvider, useTheme } from "../theme/ThemeProvider";
import AppIntro from "../components/AppIntro";

// Keep the native splash up until AppIntro mounts and takes over from it.
void SplashScreen.preventAutoHideAsync();

// Apps are always edge-to-edge (RN 0.88+).
//  - Signed-in app: content runs under the status bar; each tab's native
//    header (glass on iOS 26) handles the top edge, so nothing is painted here.
//  - Sign-in: a plain white status-bar area above the custom screen.
function AppShell() {
  const { top } = useSafeAreaInsets();
  const isAuth = useSegments()[0] === "(auth)";
  const { isDark, colors } = useTheme();
  // The sign-in screen is always the light, white brand screen.
  const lightContent = isDark && !isAuth;
  return (
    <View style={{ flex: 1, backgroundColor: isAuth ? "#FFFFFF" : colors.groupedBackground }}>
      <StatusBar barStyle={lightContent ? "light-content" : "dark-content"} />
      {isAuth ? <View style={{ height: top, backgroundColor: "#FFFFFF" }} /> : null}
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // Kept in memory (and on disk, see offline-cache) long enough to browse offline.
        gcTime: 1000 * 60 * 60 * 24 * 30,
        // Always try the network, but never blank the screen if it fails:
        // cached data stays visible and the query just reports an error.
        networkMode: "offlineFirst",
        // Don't hammer the API on 4xx (auth / not found) or when we know we're offline.
        retry: (count, error) =>
          !(isApiError(error) && error.status >= 400 && error.status < 500) &&
          !(error instanceof NetworkError) &&
          count < 2,
        refetchOnReconnect: true,
      },
    },
  });
}

export default function RootLayout() {
  const [queryClient] = useState(makeQueryClient);
  const [cacheReady, setCacheReady] = useState(false);

  // Fill the query cache from disk before any screen asks for data, then keep it saved.
  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    void restoreQueryCache(queryClient).finally(() => {
      if (cancelled) return;
      stop = persistQueryCache(queryClient);
      setCacheReady(true);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [queryClient]);

  // Coming back to the app: re-check the connection and refresh what's visible.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void probeConnection(API_URL).then((ok) => {
        if (ok) void queryClient.invalidateQueries();
      });
    });
    return () => sub.remove();
  }, [queryClient]);
  const [loaded] = useFonts({
    Bold: require("../assets/fonts/Inter-Bold.ttf"),
    SemiBold: require("../assets/fonts/Inter-SemiBold.ttf"),
    Medium: require("../assets/fonts/Inter-Medium.ttf"),
    Regular: require("../assets/fonts/Inter-Regular.ttf"),
    MBold: require("../assets/fonts/Montserrat-Bold.ttf"),
    MSemiBold: require("../assets/fonts/Montserrat-SemiBold.ttf"),
    MMedium: require("../assets/fonts/Montserrat-Medium.ttf"),
    MRegular: require("../assets/fonts/Montserrat-Regular.ttf"),
    MLight: require("../assets/fonts/Montserrat-Light.ttf"),
  });

  const [showIntro, setShowIntro] = useState(true);
  const hideIntro = useCallback(() => setShowIntro(false), []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        {(themeReady) => {
          const ready = loaded && cacheReady && themeReady;
          return (
            <View style={{ flex: 1 }}>
              {ready ? (
                <QueryClientProvider client={queryClient}>
                  <AppShell />
                </QueryClientProvider>
              ) : null}
              {showIntro ? <AppIntro ready={ready} onDone={hideIntro} /> : null}
            </View>
          );
        }}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
