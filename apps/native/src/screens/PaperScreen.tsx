import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { type Href, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { getDownloadUrl, getPaper, isApiError, NetworkError, papersByCourse } from "../lib/api";
import { markViewed, useViewedIds } from "../lib/viewed";
import SegmentedControl from "../components/SegmentedControl";
import { Chip, ChipRow } from "../components/FilterChips";
import type { Paper } from "../lib/types";
import PaperRow from "../components/PaperRow";
import LogoLoader from "../components/LogoLoader";
import FadingScrollBox from "../components/FadingScrollBox";
import OfflineBanner from "../components/OfflineBanner";
import BookmarkButton from "../components/BookmarkButton";
import { useIsOnline } from "../lib/connectivity";
import { useIsSaved, useToggleSaved } from "../lib/saved";
import { getOfflineCopy, openOfflineCopy, savePaperToDevice, useOfflineCopy } from "../lib/download";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/** About 5½ rows: the cut-off row hints that the box scrolls. */
const SITTINGS_BOX_HEIGHT = 340;

function formatSize(bytes: number) {
  return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} KB`;
}

/**
 * Hero action: scales the instant it's touched, springs back without bounce.
 * "filled" is the primary (Open), "tinted" the secondary (Download), as in iOS.
 */
function ActionButton({
  label,
  icon,
  variant,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  variant: "filled" | "tinted";
  onPress: () => void;
  busy: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const fg = variant === "filled" ? "#FFFFFF" : colors.tint;
  return (
    <Pressable
      style={{ flex: 1 }}
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: !!disabled }}
      onPressIn={() => {
        if (!reducedMotion) scale.value = withTiming(0.97, { duration: 100 });
      }}
      onPressOut={() => {
        if (!reducedMotion) scale.value = withSpring(1, { dampingRatio: 1, duration: 300 });
      }}
    >
      <Animated.View
        style={[styles.actionButton, variant === "filled" ? styles.filled : styles.tinted, style]}
      >
        {busy ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            <Feather name={icon} size={18} color={fg} />
            <Text style={[styles.actionText, { color: fg }]}>{label}</Text>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

export default function PaperScreen() {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const { paperId } = useLocalSearchParams<{ paperId: string }>();
  const paperQuery = useQuery({
    queryKey: ["papers", "detail", paperId],
    queryFn: () => getPaper(paperId!),
    enabled: !!paperId,
  });
  const paper = paperQuery.data;
  const notFound = isApiError(paperQuery.error) && paperQuery.error.status === 404;
  const courseCode = paper?.courseCode ?? null;
  const others = useQuery({
    queryKey: ["papers", "by-course", courseCode],
    queryFn: () => papersByCourse(courseCode!),
    enabled: !!courseCode,
  });
  const [opening, setOpening] = useState<string | null>(null);

  const online = useIsOnline();
  const isSaved = useIsSaved(paper?.id ?? "");
  const toggleSaved = useToggleSaved();
  const { copy, refresh: refreshCopy } = useOfflineCopy(paper);

  async function open(p: Paper) {
    if (opening) return;
    try {
      setOpening(p.id);
      const local = p.id === paper?.id ? copy : getOfflineCopy(p);
      if (local && !online) {
        await openOfflineCopy(local, p);
        markViewed(p.id);
        return;
      }
      if (!online) {
        Alert.alert(
          "You're offline",
          "Connect to the internet to open this paper. Tap Download while online to read it offline later.",
        );
        return;
      }
      const { url } = await getDownloadUrl(p.id);
      markViewed(p.id);
      // iOS renders PDFs in the in-app browser; Android hands them to a PDF viewer.
      if (Platform.OS === "ios") await WebBrowser.openBrowserAsync(url);
      else await Linking.openURL(url);
    } catch (e) {
      const local = p.id === paper?.id ? copy : getOfflineCopy(p);
      if (e instanceof NetworkError && local) {
        // Connection dropped mid-request: fall back to the saved copy.
        await openOfflineCopy(local, p).catch(() => undefined);
      } else {
        Alert.alert("Couldn't open paper", e instanceof Error ? e.message : "Please try again.");
      }
    } finally {
      setOpening(null);
    }
  }

  const [downloading, setDownloading] = useState(false);
  const [saved, setSaved] = useState(false);

  async function download(p: Paper) {
    if (downloading) return;
    if (!online && !getOfflineCopy(p)) {
      Alert.alert("You're offline", "Connect to the internet to download this paper.");
      return;
    }
    try {
      setDownloading(true);
      const result = await savePaperToDevice(p);
      refreshCopy();
      if (result === "saved") {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch (e) {
      Alert.alert("Couldn't download paper", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  const allSittings = others.data ?? (paper ? [paper] : []);
  const viewed = useViewedIds();
  const viewedSet = useMemo(() => new Set(viewed), [viewed]);
  const [kind, setKind] = useState<"all" | Paper["kind"]>("all");
  const [year, setYear] = useState<number | "undated" | null>(null);
  const yearOf = (p: Paper) => p.year ?? ("undated" as const);
  const kindCounts = (["exam", "cat", "other"] as const)
    .map((k) => ({ k, n: allSittings.filter((p) => p.kind === k).length }))
    .filter((x) => x.n > 0);
  const ofKind = kind === "all" ? allSittings : allSittings.filter((p) => p.kind === kind);
  const years = [...new Set(ofKind.map(yearOf))].sort((a, b) =>
    a === "undated" ? 1 : b === "undated" ? -1 : b - a,
  );
  const activeYear = year !== null && years.includes(year) ? year : null;
  const sittings = activeYear === null ? ofKind : ofKind.filter((p) => yearOf(p) === activeYear);
  const openedCount = allSittings.filter((p) => viewedSet.has(p.id)).length;

  return (
    <>
      <Stack.Screen
        options={{
          title: paper?.courseCode ?? "Paper",
          headerRight: paper
            ? () => <BookmarkButton saved={isSaved} onPress={() => toggleSaved(paper, !isSaved)} />
            : undefined,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <OfflineBanner />
        {paperQuery.isPending ? (
          <LogoLoader size={56} style={{ marginTop: 60 }} label="Loading paper" />
        ) : !paper ? (
          <View style={styles.message}>
            <Feather name={notFound ? "file-minus" : "wifi-off"} size={36} color={colors.tertiaryLabel} />
            <Text style={[type.title3, { marginTop: 12, textAlign: "center" }]}>
              {notFound ? "Paper not found" : "Couldn't load paper"}
            </Text>
            {!notFound ? (
              <Pressable onPress={() => void paperQuery.refetch()} style={{ marginTop: 14 }}>
                <Text style={[type.headline, { color: colors.tint }]}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            <View style={styles.hero}>
              {paper.courseCode ? <Text style={styles.heroCode}>{paper.courseCode}</Text> : null}
              <Text style={styles.heroTitle} accessibilityRole="header">
                {paper.courseName}
              </Text>
              <Text style={styles.heroMeta}>
                {[paper.sitting, paper.kind === "cat" ? "CAT" : "Exam", formatSize(paper.sizeBytes)]
                  .filter(Boolean)
                  .join("  ·  ")}
              </Text>
              <View style={styles.actions}>
                <ActionButton
                  label="Open"
                  icon="book-open"
                  variant="filled"
                  onPress={() => void open(paper)}
                  busy={opening === paper.id}
                />
                <ActionButton
                  label={saved ? "Saved" : "Download"}
                  icon={saved ? "check" : "download"}
                  variant="tinted"
                  onPress={() => void download(paper)}
                  busy={downloading}
                  disabled={saved}
                />
              </View>
              {copy ? (
                <View style={styles.offlineNote}>
                  <Feather name="check-circle" size={14} color={colors.secondaryLabel} />
                  <Text style={type.footnote}>Available offline</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.sectionTitle}>
              <Text style={type.title3} accessibilityRole="header">
                All sittings
              </Text>
              {others.data ? (
                <Text style={type.footnote}>
                  {others.data.length} {others.data.length === 1 ? "paper" : "papers"} for {paper.courseCode}
                  {openedCount ? ` · ${openedCount} opened` : ""}
                </Text>
              ) : null}
            </View>
            {kindCounts.length > 1 ? (
              <View style={styles.segmented}>
                <SegmentedControl
                  accessibilityLabel="Paper type"
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "all" as const, label: `All ${allSittings.length}` },
                    ...kindCounts.map(({ k, n }) => ({
                      value: k,
                      label: `${k === "cat" ? "CATs" : k === "exam" ? "Exams" : "Other"} ${n}`,
                    })),
                  ]}
                />
              </View>
            ) : null}
            {years.length > 1 ? (
              <View style={{ marginBottom: 10 }}>
                <ChipRow label="Year">
                  <Chip label="All years" selected={activeYear === null} onPress={() => setYear(null)} />
                  {years.map((y) => (
                    <Chip
                      key={y}
                      label={y === "undated" ? "Undated" : String(y)}
                      count={ofKind.filter((p) => yearOf(p) === y).length}
                      selected={activeYear === y}
                      dot={yearOf(paper) === y}
                      onPress={() => setYear(activeYear === y ? null : y)}
                    />
                  ))}
                </ChipRow>
              </View>
            ) : null}
            <FadingScrollBox maxHeight={SITTINGS_BOX_HEIGHT}>
              {sittings.map((p, i) => (
                <PaperRow
                  key={p.id}
                  paper={p}
                  inset={false}
                  showCourse={false}
                  first={i === 0}
                  last={i === sittings.length - 1}
                  current={p.id === paper.id}
                  viewed={viewedSet.has(p.id)}
                  busy={opening === p.id && p.id !== paper.id}
                  onOpenFromMenu={() =>
                    p.id === paper.id ? void open(p) : router.replace(`/papers/${p.id}` as Href)
                  }
                  onPress={() =>
                    p.id === paper.id ? void open(p) : router.replace(`/papers/${p.id}` as Href)
                  }
                />
              ))}
            </FadingScrollBox>
            {others.isPending && courseCode ? (
              <LogoLoader size={32} style={{ marginTop: 16 }} label="Loading sittings" />
            ) : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  hero: {
    marginHorizontal: grouped.inset,
    marginTop: 8,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.cell,
  },
  heroCode: { fontSize: 15, fontWeight: "600", color: colors.tint },
  heroTitle: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "700",
    color: colors.label,
    letterSpacing: -0.4, // large text wants slightly negative tracking
    marginTop: 4,
  },
  heroMeta: { ...StyleSheet.flatten(type.subheadline), marginTop: 8, marginBottom: 20 },
  actions: { flexDirection: "row", gap: 10 },
  offlineNote: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  actionButton: {
    height: 52,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  filled: { backgroundColor: colors.tint },
  tinted: { backgroundColor: colors.tintSoft },
  actionText: { fontSize: 17, fontWeight: "600" },
  sectionTitle: { paddingHorizontal: grouped.inset + 4, paddingTop: 28, paddingBottom: 10, gap: 2 },
  segmented: { marginHorizontal: grouped.inset, marginBottom: 10 },
  message: { alignItems: "center", paddingHorizontal: 40, paddingTop: 80 },
});
