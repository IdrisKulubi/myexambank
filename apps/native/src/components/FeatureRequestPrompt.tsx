import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import { NetworkError, submitFeatureRequest } from "../lib/api";
import { dueSlot, getSavedPhone, markSlotShown, PHONE_RE, savePhone } from "../lib/feature-prompt";
import { surveyHasPriority } from "../lib/survey";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * "What should we add?" — a page sheet where students describe their experience and
 * what they'd like to see; the server attaches their account email.
 *
 * Two ways in: the Papers "+" menu (FeatureRequestSheet, any time), and a gentle
 * once-a-day evening prompt (default export, see lib/feature-prompt.ts). Dismissing
 * the prompt counts as seen for that evening, so it never nags more than once a day.
 */

const SHOW_DELAY_MS = 6000; // let the app settle before interrupting
const MAX = 2000;
const ANDROID_TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

// True while the sheet is open from the "+" menu, so the evening prompt never stacks on it.
let sheetOpen = false;

export default function FeatureRequestPrompt() {
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  visibleRef.current = visible;

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      // Never stack on the opportunities survey, and don't follow it with a second ask.
      if (visibleRef.current || sheetOpen || surveyHasPriority()) return;
      const slot = await dueSlot();
      if (!slot) return;
      await markSlotShown(slot);
      setVisible(true);
    }, SHOW_DELAY_MS);
  }, []);

  useEffect(() => {
    schedule();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") schedule();
      else if (timer.current) clearTimeout(timer.current);
    });
    return () => {
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [schedule]);

  return <FeatureRequestSheet visible={visible} onClose={() => setVisible(false)} />;
}

export function FeatureRequestSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [experience, setExperience] = useState("");
  const [message, setMessage] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const messageRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!visible) return;
    sheetOpen = true;
    return () => {
      sheetOpen = false;
    };
  }, [visible]);

  const canSend = message.trim().length > 0 && !sending;

  function close() {
    onClose();
    if (sent) {
      setSent(false);
      setExperience("");
      setMessage("");
    }
    setError(null);
  }

  // Prefill the number used last time; it is only kept on this phone.
  useEffect(() => {
    if (visible) getSavedPhone().then((p) => p && setPhone((cur) => cur || p));
  }, [visible]);

  async function send() {
    if (!canSend) return;
    const phoneTrimmed = phone.trim();
    if (phoneTrimmed && !PHONE_RE.test(phoneTrimmed)) {
      setError("Check your phone number, or leave it blank.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      await submitFeatureRequest({
        message: message.trim(),
        experience: experience.trim() || null,
        phone: phoneTrimmed || null,
        source: Platform.OS === "ios" ? "ios" : "android",
        appVersion: Constants.expoConfig?.version ?? null,
      });
      void savePhone(phoneTrimmed);
      setSent(true);
    } catch (e) {
      setError(
        e instanceof NetworkError
          ? "Couldn't send. Check your connection and try again."
          : "Couldn't send your request. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={styles.container}>
        <View style={styles.navBar}>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" style={styles.navSide}>
            {({ pressed }) =>
              sent ? null : <Text style={[styles.navButton, pressed && styles.pressedText]}>Not now</Text>
            }
          </Pressable>
          <Text style={type.headline} accessibilityRole="header" numberOfLines={1}>
            What should we add?
          </Text>
          <View style={[styles.navSide, { alignItems: "flex-end" }]}>
            {sent ? (
              <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
                {({ pressed }) => (
                  <Text style={[styles.navButton, styles.navPrimary, pressed && styles.pressedText]}>Done</Text>
                )}
              </Pressable>
            ) : sending ? (
              <ActivityIndicator />
            ) : (
              <Pressable
                onPress={send}
                disabled={!canSend}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSend }}
              >
                {({ pressed }) => (
                  <Text
                    style={[
                      styles.navButton,
                      styles.navPrimary,
                      !canSend && { color: colors.tertiaryLabel },
                      pressed && styles.pressedText,
                    ]}
                  >
                    Send
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        </View>

        {sent ? (
          <View style={styles.success} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle" size={64} color={colors.tint} />
            <Text style={[type.title3, { marginTop: 16, textAlign: "center" }]}>Thanks, we got it</Text>
            <Text style={[type.subheadline, { marginTop: 6, textAlign: "center" }]}>
              We read every request to decide what to build next.
            </Text>
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
          >
            <Text style={styles.sectionHeader}>How&apos;s your experience so far?</Text>
            <View style={[styles.row, styles.first, styles.last]}>
              <TextInput
                value={experience}
                onChangeText={setExperience}
                placeholder="What's working, what's annoying…"
                placeholderTextColor={colors.tertiaryLabel}
                style={[type.body, styles.input, styles.multilineSmall]}
                multiline
                textAlignVertical="top"
                maxLength={MAX}
                accessibilityLabel="Your experience"
              />
            </View>
            <Text style={styles.sectionFooter}>Optional.</Text>

            <Text style={styles.sectionHeader}>What would you like us to add?</Text>
            <View style={[styles.row, styles.first, styles.last]}>
              <TextInput
                ref={messageRef}
                value={message}
                onChangeText={(t) => {
                  setMessage(t);
                  if (error) setError(null);
                }}
                placeholder="e.g. marking schemes, notes for each unit…"
                placeholderTextColor={colors.tertiaryLabel}
                style={[type.body, styles.input, styles.multiline]}
                multiline
                textAlignVertical="top"
                maxLength={MAX}
                accessibilityLabel="What to add"
              />
            </View>
            <Text style={styles.sectionFooter}>Sent to the MyExamHub team with your account email.</Text>

            <Text style={styles.sectionHeader}>Phone number</Text>
            <View style={[styles.row, styles.first, styles.last]}>
              <TextInput
                value={phone}
                onChangeText={(t) => {
                  setPhone(t);
                  if (error) setError(null);
                }}
                placeholder="e.g. 0712 345 678"
                placeholderTextColor={colors.tertiaryLabel}
                style={[type.body, styles.input]}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                autoComplete="tel"
                maxLength={24}
                accessibilityLabel="Phone number, optional"
              />
            </View>
            {error ? (
              <Text style={[styles.sectionFooter, { color: colors.destructive }]} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : (
              <Text style={styles.sectionFooter}>
                Optional. Makes it easy for us to reach you if we need to clarify your request. We won&apos;t use it
                for anything else.
              </Text>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.groupedBackground, paddingTop: ANDROID_TOP },
    navBar: {
      height: 56,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
    },
    navSide: { width: 80 },
    navButton: { fontSize: 17, lineHeight: 22, color: colors.tint },
    navPrimary: { fontWeight: "600" },
    pressedText: { opacity: 0.35 },
    sectionHeader: {
      ...StyleSheet.flatten(type.footnote),
      textTransform: "uppercase",
      paddingHorizontal: grouped.inset + 16,
      paddingTop: 20,
      paddingBottom: 6,
    },
    sectionFooter: {
      ...StyleSheet.flatten(type.footnote),
      paddingHorizontal: grouped.inset + 16,
      paddingTop: 8,
    },
    row: {
      marginHorizontal: grouped.inset,
      backgroundColor: colors.cell,
      paddingLeft: 16,
    },
    first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
    last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
    input: { minHeight: 48, paddingRight: 16, paddingVertical: 12 },
    multilineSmall: { minHeight: 80 },
    multiline: { minHeight: 132 },
    success: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingBottom: 80 },
  });
