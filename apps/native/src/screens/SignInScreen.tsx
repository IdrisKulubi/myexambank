import React, { useEffect, useRef, useState } from "react";
import * as AppleAuthentication from "expo-apple-authentication";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { RFValue } from "react-native-responsive-fontsize";
import { authClient, signIn, signUp } from "../lib/auth-client";

type Mode = "signIn" | "signUp";
type Busy = null | "email" | "google" | "apple";

/** The user closed Apple's sheet — not an error worth showing. */
function isAppleCancel(e: unknown) {
  return !!e && typeof e === "object" && "code" in e && e.code === "ERR_REQUEST_CANCELED";
}

function errorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string" && e.message) {
    return e.message;
  }
  return fallback;
}

export default function SignInScreen() {
  const [mode, setMode] = useState<Mode>("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const inFlight = useRef(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    AppleAuthentication.isAvailableAsync()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false));
  }, []);

  const isSignUp = mode === "signUp";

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
      // Success: Better Auth refreshes useSession() and the (auth) layout redirects
      // to "/". Navigating here ourselves would race that refresh and bounce back.
      if (kind === "google") {
        const { data } = await authClient.getSession();
        if (!data) setError("Sign-in did not finish in the app. Close any browser tab and try again.");
      }
    } catch (e) {
      if (kind === "apple" && isAppleCancel(e)) return;
      setError(errorMessage(e, "Couldn't reach the server. Check your connection."));
    } finally {
      setBusy(null);
      inFlight.current = false;
    }
  }

  function onSubmit() {
    const trimmedEmail = email.trim();
    if (isSignUp && !name.trim()) return setError("Enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");

    return run("email", () =>
      isSignUp
        ? signUp.email({ name: name.trim(), email: trimmedEmail, password })
        : signIn.email({ email: trimmedEmail, password }),
    );
  }

  function onGoogle() {
    return run("google", () => signIn.social({ provider: "google", callbackURL: "/" }));
  }

  // Native Sign in with Apple: iOS hands us an identity token, which the backend
  // verifies against Apple's keys (audience = our bundle ID, or Expo Go's in dev).
  function onApple() {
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
      return signIn.social({
        provider: "apple",
        idToken: {
          token: credential.identityToken,
          user: {
            ...(givenName || familyName
              ? { name: { firstName: givenName ?? undefined, lastName: familyName ?? undefined } }
              : {}),
            ...(credential.email ? { email: credential.email } : {}),
          },
        },
      });
    });
  }

  function toggleMode() {
    setMode(isSignUp ? "signIn" : "signUp");
    setError(null);
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <Image source={require("../assets/icons/logo2small.png")} style={styles.headerLogo} />
      </View>
      <ScrollView contentContainerStyle={styles.card} keyboardShouldPersistTaps="handled">
        <Image source={require("../assets/icons/logo2small.png")} style={styles.logo} />
        <Text style={styles.title}>{isSignUp ? "Create your account" : "Log in to your account"}</Text>
        <Text style={styles.subtitle}>
          {isSignUp
            ? "Get every past paper in one place."
            : "Welcome back! Please log in below."}
        </Text>

        {isSignUp && (
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Full name"
            placeholderTextColor="#98A2B3"
            autoComplete="name"
            textContentType="name"
            editable={!busy}
          />
        )}
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor="#98A2B3"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          editable={!busy}
        />
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor="#98A2B3"
          secureTextEntry
          autoCapitalize="none"
          autoComplete={isSignUp ? "new-password" : "current-password"}
          textContentType={isSignUp ? "newPassword" : "password"}
          onSubmitEditing={onSubmit}
          returnKeyType="go"
          editable={!busy}
        />

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity style={styles.buttonEmail} onPress={onSubmit} disabled={!!busy}>
          {busy === "email" ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.buttonText}>{isSignUp ? "Create account" : "Log in"}</Text>
          )}
        </TouchableOpacity>

        <View style={styles.dividerContainer}>
          <View style={styles.divider} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.divider} />
        </View>

        <TouchableOpacity style={styles.buttonGoogle} onPress={onGoogle} disabled={!!busy}>
          {busy === "google" ? (
            <ActivityIndicator color="#0D87E1" />
          ) : (
            <>
              <Image style={styles.googleIcon} source={require("../assets/icons/google.png")} />
              <Text style={[styles.buttonText, { color: "#344054" }]}>Continue with Google</Text>
            </>
          )}
        </TouchableOpacity>

        {appleAvailable ? (
          busy === "apple" ? (
            <View style={[styles.appleButton, styles.appleBusy]}>
              <ActivityIndicator color="white" />
            </View>
          ) : (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={
                isSignUp
                  ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                  : AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
              }
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={10}
              style={styles.appleButton}
              onPress={onApple}
            />
          )
        ) : null}

        <TouchableOpacity style={styles.switchRow} onPress={toggleMode} disabled={!!busy}>
          <Text style={styles.switchText}>
            {isSignUp ? "Already have an account? " : "Don’t have an account? "}
          </Text>
          <Text style={styles.switchLink}>{isSignUp ? "Log in" : "Sign up"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  header: { backgroundColor: "#0D87E1", height: 67, justifyContent: "center", alignItems: "center" },
  headerLogo: { width: 46, height: 46, borderRadius: 20, resizeMode: "contain" },
  card: { padding: 20, alignItems: "center" },
  logo: { width: 74, height: 74, marginTop: 12, resizeMode: "contain" },
  title: { marginTop: 28, fontSize: RFValue(20), fontFamily: "MSemiBold", color: "#2D2D2D" },
  subtitle: {
    marginTop: 8,
    marginBottom: 28,
    fontSize: RFValue(13),
    fontFamily: "MRegular",
    color: "#555",
    textAlign: "center",
  },
  input: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#D0D5DD",
    borderRadius: 10,
    padding: 14,
    marginBottom: 14,
    fontFamily: "MRegular",
    fontSize: RFValue(14),
    color: "#2D2D2D",
  },
  errorText: {
    alignSelf: "flex-start",
    marginBottom: 10,
    marginLeft: 4,
    color: "tomato",
    fontFamily: "MMedium",
    fontSize: RFValue(13),
  },
  buttonEmail: {
    backgroundColor: "#0D87E1",
    borderRadius: 10,
    width: "100%",
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    marginBottom: 22,
  },
  buttonText: { textAlign: "center", color: "#FFF", fontFamily: "MSemiBold", fontSize: RFValue(14) },
  dividerContainer: { flexDirection: "row", alignItems: "center", width: "100%", marginBottom: 22 },
  divider: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: "#98A2B3" },
  dividerText: { marginHorizontal: 10, color: "#667085", fontFamily: "MMedium" },
  buttonGoogle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D0D5DD",
    width: "100%",
    minHeight: 48,
    marginBottom: 28,
  },
  googleIcon: { width: 24, height: 24, marginRight: 12 },
  appleButton: { width: "100%", height: 48, marginTop: -14, marginBottom: 28 },
  appleBusy: { backgroundColor: "#000", borderRadius: 10, alignItems: "center", justifyContent: "center" },
  switchRow: { flexDirection: "row", padding: 6 },
  switchText: { fontFamily: "MRegular", color: "#2D2D2D" },
  switchLink: { fontFamily: "MSemiBold", color: "#0D87E1" },
});
