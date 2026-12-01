import React, { useEffect, useRef, useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Image,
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
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { NetworkError, isApiError } from "../lib/api";
import type { PaperKind, PaperStatus } from "../lib/types";
import {
  MAX_PAGES,
  MY_UPLOADS_KEY,
  choosePagePhotos,
  pickDocument,
  submitUpload,
  takePagePhoto,
  type PickedFile,
  type PickedPage,
} from "../lib/upload";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";
import SegmentedControl from "./SegmentedControl";

/*
 * Upload a Paper, presented as an iOS page sheet (a modal task: Cancel / title / Upload).
 *  1. What are you uploading? A PDF or Word file, or photos of the pages.
 *  2. Details search needs: course code, exam or CAT name, year (+ optional month), type.
 * Student uploads wait for review; the success screen says so plainly.
 * The draft survives closing the sheet and clears only after a successful upload.
 */

const KINDS: { value: PaperKind; label: string }[] = [
  { value: "exam", label: "Exam" },
  { value: "cat", label: "CAT" },
  { value: "other", label: "Other" },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "apr", "April", "04" → "April"; "" → null; anything else → undefined (invalid). */
function parseMonth(input: string): string | null | undefined {
  const t = input.trim().toLowerCase();
  if (!t) return null;
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= 12) return MONTHS[n - 1];
  return MONTHS.find((m) => t.length >= 3 && m.toLowerCase().startsWith(t));
}

const THIS_YEAR = new Date().getFullYear();
const ANDROID_TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

function ease() {
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

function formatSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

type Phase = "edit" | "sending" | "done";

export default function UploadSheet({
  visible,
  onClose,
  onShowUploads,
}: {
  visible: boolean;
  onClose: () => void;
  /** When given, the success screen offers a link to My Uploads. */
  onShowUploads?: () => void;
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const queryClient = useQueryClient();

  const [file, setFile] = useState<PickedFile | null>(null);
  const [pages, setPages] = useState<PickedPage[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [kind, setKind] = useState<PaperKind>("exam");
  const [phase, setPhase] = useState<Phase>("edit");
  const [result, setResult] = useState<PaperStatus>("pending");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const progress = useSharedValue(0);
  const [percent, setPercent] = useState(0);
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const yearRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const monthRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const reset = () => {
    setFile(null);
    setPages([]);
    setCode("");
    setName("");
    setYear("");
    setMonth("");
    setKind("exam");
    setTouched({});
    setError(null);
    setPhase("edit");
    progress.value = 0;
    setPercent(0);
  };

  // After a successful upload, start fresh the next time the sheet opens.
  useEffect(() => {
    if (!visible && phase === "done") reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, phase]);

  // Validation (shown inline once a field has been left).
  const yearNum = Number(year);
  const codeOk = code.trim().length >= 2;
  const nameOk = name.trim().length >= 1;
  const yearOk = /^\d{4}$/.test(year) && yearNum >= 1950 && yearNum <= THIS_YEAR + 1;
  const parsedMonth = parseMonth(month);
  const monthOk = parsedMonth !== undefined;
  const hasSource = !!file || pages.length > 0;
  const sending = phase === "sending";
  const canSubmit = hasSource && codeOk && nameOk && yearOk && monthOk && phase === "edit";

  const fieldError =
    touched.code && !codeOk
      ? "Enter the course code, like BBT 2104."
      : touched.name && !nameOk
        ? "Enter the exam or CAT name."
        : touched.year && !yearOk
          ? `Enter the year it was sat, like ${THIS_YEAR - 1}.`
          : touched.month && !monthOk
            ? "Enter a month like April, or leave it empty."
            : null;

  const touch = (k: string) => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));

  async function chooseFile() {
    const f = await pickDocument();
    if (!f) return;
    ease();
    setPages([]);
    setFile(f);
    setError(null);
  }

  async function addPages(from: "camera" | "library") {
    const remaining = MAX_PAGES - pages.length;
    if (remaining <= 0) {
      Alert.alert("That's the maximum", `You can add up to ${MAX_PAGES} pages.`);
      return;
    }
    const added = from === "camera" ? await takePagePhoto() : await choosePagePhotos(remaining);
    if (!added.length) return;
    ease();
    setFile(null);
    setPages((p) => [...p, ...added].slice(0, MAX_PAGES));
    setError(null);
  }

  function askAddPage() {
    const options = ["Take Photo", "Choose from Library", "Cancel"];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex: 2, title: "Add a page" },
        (i) => (i === 0 ? void addPages("camera") : i === 1 ? void addPages("library") : undefined),
      );
    } else {
      Alert.alert("Add a page", undefined, [
        { text: "Take Photo", onPress: () => void addPages("camera") },
        { text: "Choose from Library", onPress: () => void addPages("library") },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  }

  function removePage(i: number) {
    ease();
    setPages((p) => p.filter((_, j) => j !== i));
  }

  function clearSource() {
    ease();
    setFile(null);
    setPages([]);
  }

  async function submit() {
    setTouched({ code: true, name: true, year: true, month: true });
    if (!canSubmit) return;
    setPhase("sending");
    setError(null);
    try {
      const res = await submitUpload(
        file ? { file } : { pages },
        { courseCode: code.trim(), courseName: name.trim(), year: yearNum, month: parsedMonth ?? null, kind },
        (f) => {
          progress.value = withTiming(f, { duration: 200 });
          setPercent(Math.round(f * 100));
        },
      );
      progress.value = withTiming(1, { duration: 200 });
      setResult(res.status);
      void queryClient.invalidateQueries({ queryKey: MY_UPLOADS_KEY });
      if (res.status === "approved") void queryClient.invalidateQueries({ queryKey: ["papers"] });
      ease();
      setPhase("done");
    } catch (e) {
      setPhase("edit");
      progress.value = 0;
      setPercent(0);
      setError(
        e instanceof NetworkError
          ? "Couldn't upload. Check your connection and try again."
          : isApiError(e)
            ? e.message
            : e instanceof Error
              ? e.message
              : "Couldn't upload. Please try again.",
      );
    }
  }

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={sending ? () => undefined : onClose}
    >
      <View style={styles.container}>
        {/* Navigation bar */}
        <View style={styles.navBar}>
          <View style={styles.navSide}>
            {phase === "edit" ? (
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
                {({ pressed }) => <Text style={[styles.navButton, pressed && styles.pressedText]}>Cancel</Text>}
              </Pressable>
            ) : null}
          </View>
          <Text style={type.headline} accessibilityRole="header" numberOfLines={1}>
            Upload a Paper
          </Text>
          <View style={[styles.navSide, { alignItems: "flex-end" }]}>
            {phase === "done" ? (
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
                {({ pressed }) => (
                  <Text style={[styles.navButton, styles.navPrimary, pressed && styles.pressedText]}>Done</Text>
                )}
              </Pressable>
            ) : sending ? (
              <ActivityIndicator />
            ) : (
              <Pressable
                onPress={submit}
                disabled={!canSubmit}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSubmit }}
              >
                {({ pressed }) => (
                  <Text
                    style={[
                      styles.navButton,
                      styles.navPrimary,
                      !canSubmit && { color: colors.tertiaryLabel },
                      pressed && styles.pressedText,
                    ]}
                  >
                    Upload
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        </View>

        {phase === "done" ? (
          <View style={styles.success} accessibilityLiveRegion="polite">
            <Ionicons
              name={result === "approved" ? "checkmark-circle" : "time"}
              size={64}
              color={result === "approved" ? colors.success : colors.tint}
            />
            <Text style={[type.title3, { marginTop: 16, textAlign: "center" }]}>
              {result === "approved" ? "Published" : "Thanks for sharing!"}
            </Text>
            <Text style={[type.subheadline, { marginTop: 6, textAlign: "center" }]}>
              {result === "approved"
                ? "It's in search for everyone now."
                : "Your paper is waiting for review. Once it's approved, every student can find it in search."}
            </Text>
            <View style={{ marginTop: 24, gap: 14, alignItems: "center" }}>
              {onShowUploads ? (
                <Pressable onPress={onShowUploads} hitSlop={8} accessibilityRole="button">
                  {({ pressed }) => (
                    <Text style={[type.headline, { color: colors.tint }, pressed && styles.pressedText]}>
                      See My Uploads
                    </Text>
                  )}
                </Pressable>
              ) : null}
              <Pressable onPress={reset} hitSlop={8} accessibilityRole="button">
                {({ pressed }) => (
                  <Text style={[type.body, { color: colors.tint }, pressed && styles.pressedText]}>Upload Another</Text>
                )}
              </Pressable>
            </View>
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
            scrollEnabled={!sending}
          >
            <View pointerEvents={sending ? "none" : "auto"} style={sending && { opacity: 0.6 }}>
              {/* 1. The file */}
              <Text style={styles.sectionHeader}>Paper</Text>
              {file ? (
                <View style={[styles.row, styles.first, styles.last]}>
                  <View style={styles.rowBody}>
                    <Ionicons name="document-text" size={28} color={colors.tint} />
                    <View style={{ flex: 1 }}>
                      <Text style={type.body} numberOfLines={1}>
                        {file.name}
                      </Text>
                      <Text style={type.footnote}>
                        {[file.mimeType === "application/pdf" ? "PDF" : "Word", formatSize(file.size)]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </View>
                    <Pressable onPress={clearSource} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove file">
                      {({ pressed }) => (
                        <Ionicons name="close-circle" size={22} color={pressed ? colors.secondaryLabel : colors.tertiaryLabel} />
                      )}
                    </Pressable>
                  </View>
                </View>
              ) : pages.length ? (
                <View style={[styles.row, styles.first, styles.last, { paddingLeft: 0 }]}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pages}>
                    {pages.map((p, i) => (
                      <View key={p.uri + i} style={styles.pageThumb}>
                        <Image source={{ uri: p.uri }} style={styles.pageImage} accessibilityIgnoresInvertColors />
                        <View style={styles.pageNumber}>
                          <Text style={styles.pageNumberText}>{i + 1}</Text>
                        </View>
                        <Pressable
                          onPress={() => removePage(i)}
                          hitSlop={8}
                          style={styles.pageRemove}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove page ${i + 1}`}
                        >
                          <Ionicons name="close-circle" size={22} color="#fff" />
                        </Pressable>
                      </View>
                    ))}
                    {pages.length < MAX_PAGES ? (
                      <Pressable
                        onPress={askAddPage}
                        accessibilityRole="button"
                        accessibilityLabel="Add a page"
                        style={({ pressed }) => [styles.pageThumb, styles.addPage, pressed && { backgroundColor: colors.cellPressed }]}
                      >
                        <Ionicons name="add" size={28} color={colors.tint} />
                        <Text style={[type.caption, { color: colors.tint }]}>Add Page</Text>
                      </Pressable>
                    ) : null}
                  </ScrollView>
                </View>
              ) : (
                <>
                  <SourceRow first icon="document-text-outline" label="Choose PDF or Word File" onPress={chooseFile} />
                  <SourceRow icon="camera-outline" label="Take Photos of Pages" onPress={() => void addPages("camera")} />
                  <SourceRow last icon="images-outline" label="Choose Photos" onPress={() => void addPages("library")} />
                </>
              )}
              <Text style={styles.sectionFooter}>
                {pages.length
                  ? `${pages.length} ${pages.length === 1 ? "page" : "pages"}. They're joined into one PDF in this order.`
                  : file
                    ? "Tap ⓧ to choose a different file."
                    : "Photograph each page in good light, flat and in order."}
              </Text>

              {/* 2. Details for search */}
              <Text style={styles.sectionHeader}>Details</Text>
              <Field
                first
                label="Course code"
                value={code}
                onChangeText={setCode}
                onBlur={() => touch("code")}
                placeholder="BBT 2104"
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => nameRef.current?.focus()}
                maxLength={30}
                invalid={touched.code && !codeOk}
              />
              <Field
                inputRef={nameRef}
                label="Name"
                value={name}
                onChangeText={setName}
                onBlur={() => touch("name")}
                placeholder="Integral Calculus"
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => yearRef.current?.focus()}
                maxLength={200}
                invalid={touched.name && !nameOk}
              />
              <Field
                inputRef={yearRef}
                label="Year"
                value={year}
                onChangeText={(t) => setYear(t.replace(/\D/g, "").slice(0, 4))}
                onBlur={() => touch("year")}
                placeholder={String(THIS_YEAR - 1)}
                keyboardType="number-pad"
                returnKeyType="next"
                onSubmitEditing={() => monthRef.current?.focus()}
                maxLength={4}
                invalid={touched.year && !yearOk}
              />
              <Field
                inputRef={monthRef}
                label="Month"
                value={month}
                onChangeText={setMonth}
                onBlur={() => {
                  touch("month");
                  if (parsedMonth) setMonth(parsedMonth);
                }}
                placeholder="Optional"
                autoCapitalize="words"
                returnKeyType="done"
                maxLength={20}
                invalid={touched.month && !monthOk}
              />
              <View style={[styles.row, styles.last]}>
                <View style={[styles.rowBody, { paddingVertical: 10 }]}>
                  <Text style={[type.body, styles.fieldLabel]}>Type</Text>
                  <View style={{ flex: 1 }}>
                    <SegmentedControl options={KINDS} value={kind} onChange={setKind} accessibilityLabel="Type of paper" />
                  </View>
                </View>
              </View>
              {error ? (
                <Text style={[styles.sectionFooter, { color: colors.destructive }]} accessibilityLiveRegion="polite">
                  {error}
                </Text>
              ) : fieldError ? (
                <Text style={[styles.sectionFooter, { color: colors.destructive }]} accessibilityLiveRegion="polite">
                  {fieldError}
                </Text>
              ) : (
                <Text style={styles.sectionFooter}>
                  The code, name and year are how other students will find it. Uploads are checked by the MyExamHub
                  team before they appear in search.
                </Text>
              )}
            </View>

            {sending ? (
              <View style={styles.progressBlock} accessibilityLiveRegion="polite" accessibilityLabel={`Uploading, ${percent} percent`}>
                <View style={styles.progressTrack}>
                  <Animated.View style={[styles.progressFill, bar]} />
                </View>
                <Text style={[type.footnote, { marginTop: 8 }]}>
                  {percent < 95 ? `Uploading… ${percent}%` : pages.length ? "Putting your pages together…" : "Finishing up…"}
                </Text>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

function SourceRow({
  icon,
  label,
  onPress,
  first,
  last,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  first?: boolean;
  last?: boolean;
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, first && styles.first, last && styles.last, pressed && { backgroundColor: colors.cellPressed }]}
    >
      <View style={[styles.rowBody, !last && styles.separator]}>
        <Ionicons name={icon} size={22} color={colors.tint} style={{ width: 28 }} />
        <Text style={[type.body, { flex: 1, color: colors.tint }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

type FieldProps = React.ComponentProps<typeof TextInput> & {
  label: string;
  first?: boolean;
  invalid?: boolean;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
};

/** iOS form row: fixed-width label on the left, the input fills the rest. */
function Field({ label, first, invalid, inputRef, ...input }: FieldProps) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.row, first && styles.first]}>
      <View style={[styles.rowBody, styles.separator]}>
        <Text style={[type.body, styles.fieldLabel, invalid && { color: colors.destructive }]}>{label}</Text>
        <TextInput
          ref={inputRef}
          placeholderTextColor={colors.tertiaryLabel}
          style={[type.body, styles.input]}
          accessibilityLabel={label}
          {...input}
        />
      </View>
    </View>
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
    row: { marginHorizontal: grouped.inset, backgroundColor: colors.cell, paddingLeft: 16 },
    first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
    last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
    rowBody: { minHeight: 48, flexDirection: "row", alignItems: "center", paddingRight: 16, gap: 10 },
    separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
    fieldLabel: { width: 104 },
    input: { flex: 1, minHeight: 48, paddingVertical: 12 },
    pages: { padding: 12, gap: 10 },
    pageThumb: { width: 76, height: 102, borderRadius: 8, overflow: "hidden", backgroundColor: colors.fill },
    pageImage: { width: "100%", height: "100%" },
    pageNumber: {
      position: "absolute",
      left: 6,
      bottom: 6,
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 5,
      backgroundColor: "rgba(0,0,0,0.6)",
      alignItems: "center",
      justifyContent: "center",
    },
    pageNumberText: { color: "#fff", fontSize: 12, fontWeight: "600" },
    pageRemove: { position: "absolute", top: 4, right: 4, shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 3 },
    addPage: {
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      backgroundColor: colors.tintSoft,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.tint,
    },
    progressBlock: { marginHorizontal: grouped.inset + 16, marginTop: 24 },
    progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.fill, overflow: "hidden" },
    progressFill: { height: "100%", borderRadius: 3, backgroundColor: colors.tint },
    success: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingBottom: 80 },
  });
