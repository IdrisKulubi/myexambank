import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  LayoutAnimation,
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
import { NetworkError, reportProblem, type ProblemCategory } from "../lib/api";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * Report a Problem, presented as a native iOS page sheet (swipe down to dismiss,
 * system springs). Laid out like an iOS form: Cancel / title / Send bar, a
 * checkmark list for the kind of problem, then text fields. The draft survives
 * closing the sheet and is cleared only after a successful send.
 */

const CATEGORIES: { value: ProblemCategory; label: string; aboutPaper: boolean; placeholder: string }[] = [
  {
    value: "wrong_paper",
    label: "Wrong course, year or sitting",
    aboutPaper: true,
    placeholder: "What should it say instead?",
  },
  {
    value: "unreadable",
    label: "Missing pages or won't open",
    aboutPaper: true,
    placeholder: "Which pages are missing, or what happens when you open it?",
  },
  { value: "duplicate", label: "Duplicate paper", aboutPaper: true, placeholder: "Where else does it appear?" },
  {
    value: "inappropriate",
    label: "Shouldn't be on MyExamHub",
    aboutPaper: true,
    placeholder: "Tell us why it should be removed.",
  },
  {
    value: "app_bug",
    label: "Something in the app isn't working",
    aboutPaper: false,
    placeholder: "What were you doing, and what went wrong?",
  },
  { value: "other", label: "Something else", aboutPaper: false, placeholder: "Tell us what's going on." },
];

const MAX_MESSAGE = 2000;
const ANDROID_TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

function ease() {
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

export default function ReportProblemSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [category, setCategory] = useState<ProblemCategory | null>(null);
  const [paperRef, setPaperRef] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const detailsRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const selected = CATEGORIES.find((c) => c.value === category);
  const canSend = !!category && message.trim().length > 0 && !sending;

  // After a successful send, start fresh the next time the sheet opens.
  useEffect(() => {
    if (!visible && sent) {
      setCategory(null);
      setPaperRef("");
      setMessage("");
      setSent(false);
    }
  }, [visible, sent]);

  function choose(value: ProblemCategory) {
    if (value === category) return;
    ease();
    setCategory(value);
    setError(null);
  }

  async function send() {
    if (!canSend || !category) return;
    setSending(true);
    setError(null);
    try {
      await reportProblem({
        category,
        message: message.trim(),
        paperRef: selected?.aboutPaper ? paperRef.trim() || null : null,
        appVersion: Constants.expoConfig?.version ?? null,
        platform: `${Platform.OS} ${Platform.Version}`,
      });
      ease();
      setSent(true);
    } catch (e) {
      setError(
        e instanceof NetworkError
          ? "Couldn't send. Check your connection and try again."
          : "Couldn't send your report. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Navigation bar */}
        <View style={styles.navBar}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" style={styles.navSide}>
            {({ pressed }) =>
              sent ? null : <Text style={[styles.navButton, pressed && styles.pressedText]}>Cancel</Text>
            }
          </Pressable>
          <Text style={type.headline} accessibilityRole="header" numberOfLines={1}>
            Report a Problem
          </Text>
          <View style={[styles.navSide, { alignItems: "flex-end" }]}>
            {sent ? (
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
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
            <Text style={[type.title3, { marginTop: 16, textAlign: "center" }]}>Thanks for letting us know</Text>
            <Text style={[type.subheadline, { marginTop: 6, textAlign: "center" }]}>
              We&apos;ll look into it and fix what we can.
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
            <Text style={styles.sectionHeader}>What&apos;s wrong?</Text>
            {CATEGORIES.map((c, i) => {
              const isSelected = c.value === category;
              const last = i === CATEGORIES.length - 1;
              return (
                <Pressable
                  key={c.value}
                  onPress={() => choose(c.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.row,
                    i === 0 && styles.first,
                    last && styles.last,
                    pressed && { backgroundColor: colors.cellPressed },
                  ]}
                >
                  <View style={[styles.rowBody, !last && styles.separator]}>
                    <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
                      {c.label}
                    </Text>
                    {isSelected ? <Ionicons name="checkmark" size={20} color={colors.tint} /> : null}
                  </View>
                </Pressable>
              );
            })}

            {selected?.aboutPaper ? (
              <>
                <Text style={styles.sectionHeader}>Which paper?</Text>
                <View style={[styles.row, styles.first, styles.last]}>
                  <TextInput
                    value={paperRef}
                    onChangeText={setPaperRef}
                    placeholder="e.g. BBS 1101, May 2024"
                    placeholderTextColor={colors.tertiaryLabel}
                    style={[type.body, styles.input]}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => detailsRef.current?.focus()}
                    maxLength={200}
                    accessibilityLabel="Which paper"
                  />
                </View>
                <Text style={styles.sectionFooter}>Optional. The course code and sitting help us find it.</Text>
              </>
            ) : null}

            {category ? (
              <>
                <Text style={styles.sectionHeader}>Details</Text>
                <View style={[styles.row, styles.first, styles.last]}>
                  <TextInput
                    ref={detailsRef}
                    value={message}
                    onChangeText={(t) => {
                      setMessage(t);
                      if (error) setError(null);
                    }}
                    placeholder={selected?.placeholder}
                    placeholderTextColor={colors.tertiaryLabel}
                    style={[type.body, styles.input, styles.multiline]}
                    multiline
                    textAlignVertical="top"
                    maxLength={MAX_MESSAGE}
                    accessibilityLabel="Details"
                  />
                </View>
                {error ? (
                  <Text style={[styles.sectionFooter, { color: colors.destructive }]} accessibilityLiveRegion="polite">
                    {error}
                  </Text>
                ) : (
                  <Text style={styles.sectionFooter}>
                    Sent to the MyExamHub team with your account, app version and device type.
                    {message.length > MAX_MESSAGE - 200 ? `  ${MAX_MESSAGE - message.length} characters left.` : ""}
                  </Text>
                )}
              </>
            ) : (
              <Text style={styles.sectionFooter}>Choose the one that fits best.</Text>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.groupedBackground, paddingTop: ANDROID_TOP },
  navBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  navSide: { width: 72 },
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
  rowBody: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 16,
    gap: 8,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  input: { minHeight: 48, paddingRight: 16, paddingVertical: 12 },
  multiline: { minHeight: 132 },
  success: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingBottom: 80 },
});
