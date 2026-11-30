import { useState } from "react";
import { useFonts } from "expo-font";
import { Stack, useSegments } from "expo-router";
import { StatusBar, View } from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isApiError } from "../lib/api";

// Apps are always edge-to-edge (RN 0.88+), so paint the status-bar area
// ourselves using the real top inset instead of a hard-coded height.
function AppShell() {
  const { top } = useSafeAreaInsets();
  // Auth screens are white edge-to-edge; the rest of the app has a brand-blue bar.
  const isAuth = useSegments()[0] === "(auth)";
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: top, backgroundColor: isAuth ? "#FFFFFF" : "#0D87E1" }}>
        <StatusBar barStyle={isAuth ? "dark-content" : "light-content"} />
      </View>
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // Don't hammer the API on 4xx (auth / not found); retry transient failures.
        retry: (count, error) =>
          !(isApiError(error) && error.status >= 400 && error.status < 500) && count < 2,
      },
    },
  });
}

export default function RootLayout() {
  const [queryClient] = useState(makeQueryClient);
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

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppShell />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
