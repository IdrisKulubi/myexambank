import React, { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as AppleAuthentication from "expo-apple-authentication";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { API_URL, authClient, signIn } from "../lib/auth-client";
import { LIBRARY_TOTALS } from "../lib/demo-papers";
import { isNetworkFailure, NETWORK_BLOCKED_MESSAGE, withNetworkRetry } from "../lib/network-errors";
import LiveSearchDemo from "../components/LiveSearchDemo";

/*
 * Sign-in: Google or Apple only (one screen covers sign-in and sign-up).
 * Hero: LiveSearchDemo — the app demonstrating itself ("show, don't tell").
 * Design notes (apple-design skill):
 *  - Restraint: one purpose, two actions, nothing else competing.
 *  - System font (SF Pro on iOS) with size-specific tracking: tight on the
 *    large headline, neutral on body.
 *  - Actions sit in the thumb zone; Apple first on iOS (App Store guideline).
 *  - Feedback on press-DOWN (instant scale), released with a critically
 *    damped spring (no bounce — nothing was flicked).
 *  - Reduced Motion: entrance animations and press scaling are skipped.
 */

const INK = "#1D1D1F"; // Apple's near-black for text
const SECONDARY = "#6E6E73"; // Apple's secondary label gray
const HAIRLINE = "rgba(0,0,0,0.12)";

type Busy = null | "google" | "apple" | "reviewer";

/** The user closed Apple's sheet — not an error worth showing. */
function isAppleCancel(e: unknown) {
  return !!e && typeof e === "object" && "code" in e && e.code === "ERR_REQUEST_CANCELED";
}

function errorMessage(e: unknown, fallback: string) {
  if (isNetworkFailure(e)) return NETWORK_BLOCKED_MESSAGE;
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string" && e.message) {
    return e.message;
  }
  return fallback;
}

/** Pressable that scales down the instant it's touched and springs back on release. */
function PressScale({
  onPress,
  disabled,
  style,
  children,
  accessibilityLabel,
}: {
  onPress: () => void;
  disabled?: boolean;
  style?: object;
  children: ReactNode;
  accessibilityLabel: string;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        if (!reducedMotion) scale.value = withTiming(0.97, { duration: 100 });
      }}
      onPressOut={() => {
        if (!reducedMotion) scale.value = withSpring(1, { dampingRatio: 1, duration: 300 });
      }}
    >
      <Animated.View style={[style, animated, disabled && styles.disabled]}>{children}</Animated.View>
    </Pressable>
  );
}

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [nativeApple, setNativeApple] = useState(false);
  const [reviewerLogin, setReviewerLogin] = useState(false);
  const inFlight = useRef(false);

  // Admin-controlled: the server says whether to show "Reviewer login" right now.
  // Any failure leaves it hidden.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/api/config`, { headers: { "Cache-Control": "no-cache" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!cancelled) setReviewerLogin(c?.reviewerLogin === true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    AppleAuthentication.isAvailableAsync()
      .then(setNativeApple)
      .catch(() => setNativeApple(false));
  }, []);

  async function run(kind: Exclude<Busy, null>, fn: () => Promise<{ error: unknown } | void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setBusy(kind);
    try {
      const result = await fn();
      if (result && result.error) {
        setError(errorMessage(result.error, "Something went wrong. Please try again."));
        return;
      }
      // Browser-based flows: confirm the session actually landed in the app.
      if (kind === "google" || (kind === "apple" && !nativeApple)) {
        const { data } = await authClient.getSession();
        if (!data) setError("Sign-in didn't finish. Close the browser tab and try again.");
      }
      // Success: useSession() updates and the (auth) layout redirects to "/".
    } catch (e) {
      if (kind === "apple" && isAppleCancel(e)) return;
      setError(errorMessage(e, "Couldn't reach MyExamHub. Check your connection."));
    } finally {
      setBusy(null);
      inFlight.current = false;
    }
  }

  function onGoogle() {
    return run("google", () =>
      withNetworkRetry(() => signIn.social({ provider: "google", callbackURL: "/" })),
    );
  }

  function onReviewer() {
    return run("reviewer", async () => {
      const res = await authClient.$fetch("/reviewer-login", { method: "POST" });
      if (res.error) return { error: { message: "Reviewer login isn't available right now." } };
      await authClient.getSession();
    });
  }

  function onApple() {
    // Android (or iOS without native support): Apple's web sign-in in a browser.
    if (!nativeApple) {
      return run("apple", () =>
        withNetworkRetry(() => signIn.social({ provider: "apple", callbackURL: "/" })),
      );
    }
    // iOS: native sheet → identity token → verified by our backend.
    return run("apple", async () => {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        return { error: { message: "Apple didn't return a sign-in token. Please try again." } };
      }
      // Apple only shares the name/email on the very first sign-in, so pass them on.
      const { givenName, familyName } = credential.fullName ?? {};
      const token = credential.identityToken;
      return withNetworkRetry(() =>
        signIn.social({
          provider: "apple",
          idToken: {
            token,
            user: {
              ...(givenName || familyName
                ? { name: { firstName: givenName ?? undefined, lastName: familyName ?? undefined } }
                : {}),
              ...(credential.email ? { email: credential.email } : {}),
            },
          },
        }),
      );
    });
  }

  const appleButton = nativeApple ? (
    busy === "apple" ? (
      <View style={[styles.button, styles.appleButton]}>
        <ActivityIndicator color="#fff" />
      </View>
    ) : (
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={14}
        style={styles.nativeAppleButton}
        onPress={onApple}
      />
    )
  ) : (
    <PressScale
      onPress={onApple}
      disabled={!!busy}
      style={[styles.button, styles.appleButton]}
      accessibilityLabel="Continue with Apple"
    >
      {busy === "apple" ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          <Ionicons name="logo-apple" size={20} color="#fff" style={styles.buttonIcon} />
          <Text style={[styles.buttonText, { color: "#fff" }]}>Continue with Apple</Text>
        </>
      )}
    </PressScale>
  );

  const googleButton = (
    <PressScale
      onPress={onGoogle}
      disabled={!!busy}
      style={[styles.button, styles.googleButton]}
      accessibilityLabel="Continue with Google"
    >
      {busy === "google" ? (
        <ActivityIndicator color={INK} />
      ) : (
        <>
          <Image source={require("../assets/icons/google.png")} style={styles.googleIcon} />
          <Text style={[styles.buttonText, { color: INK }]}>Continue with Google</Text>
        </>
      )}
    </PressScale>
  );

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
      <View>
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(400)} style={styles.brandRow}>
          <Image source={require("../assets/icons/logo2small.png")} style={styles.brandMark} />
          <Text style={styles.brandName}>MyExamHub</Text>
        </Animated.View>

        <View style={styles.demo}>
          <LiveSearchDemo />
        </View>

        <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(450).delay(380)}>
          <Text maxFontSizeMultiplier={1.3} style={styles.headline}>
            Type a course.{"\n"}Get every sitting.
          </Text>
          <Text maxFontSizeMultiplier={1.4} style={styles.subtitle}>
            Past exams and CATs from {LIBRARY_TOTALS.courses.toLocaleString()} courses, opened in
            seconds.
          </Text>
        </Animated.View>
      </View>

      <Animated.View
        entering={reducedMotion ? undefined : FadeInDown.duration(450).delay(480)}
        style={styles.actions}
      >
        {error ? (
          <View style={styles.errorBox} accessibilityRole="alert">
            <Feather name="alert-circle" size={16} color="#C4291C" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* Apple first on iOS, Google first elsewhere. */}
        {Platform.OS === "ios" ? (
          <>
            {appleButton}
            {googleButton}
          </>
        ) : (
          <>
            {googleButton}
            {appleButton}
          </>
        )}

        {reviewerLogin ? (
          <PressScale
            onPress={onReviewer}
            disabled={!!busy}
            style={[styles.button, styles.reviewerButton]}
            accessibilityLabel="Reviewer login"
          >
            {busy === "reviewer" ? (
              <ActivityIndicator color={INK} />
            ) : (
              <Text style={[styles.buttonText, { color: INK }]}>Reviewer login</Text>
            )}
          </PressScale>
        ) : null}

        <Text maxFontSizeMultiplier={1.4} style={styles.footnote}>
          New here? Continuing creates your account. We only use your name and email to sign
          you in.
        </Text>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFFFFF" },
  content: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 12,
  },

  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandMark: { width: 28, height: 28, borderRadius: 7, resizeMode: "contain" },
  brandName: { fontSize: 17, fontWeight: "600", color: INK, letterSpacing: -0.2 },

  demo: { marginTop: 28, marginBottom: 8 },

  headline: {
    fontSize: 34,
    lineHeight: 39,
    fontWeight: "700",
    color: INK,
    letterSpacing: -0.7, // ≈ -0.02em: large text wants negative tracking
  },
  subtitle: {
    marginTop: 12,
    fontSize: 17,
    lineHeight: 24,
    color: SECONDARY,
    letterSpacing: -0.2,
  },

  actions: { marginTop: 32, gap: 12 },
  button: {
    height: 54,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  nativeAppleButton: { height: 54, width: "100%" },
  appleButton: { backgroundColor: "#000000" },
  googleButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: HAIRLINE,
  },
  reviewerButton: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(0,0,0,0.25)",
  },
  buttonIcon: { marginRight: 8, marginTop: -2 },
  googleIcon: { width: 20, height: 20, marginRight: 10 },
  buttonText: { fontSize: 17, fontWeight: "600", letterSpacing: -0.2 },
  disabled: { opacity: 0.55 },

  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FDECEA",
  },
  errorText: { flex: 1, fontSize: 14, lineHeight: 19, color: "#8A1C12" },

  footnote: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: SECONDARY,
    textAlign: "center",
  },
});
