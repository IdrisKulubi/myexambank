import React, { useState } from "react";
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
import { getDownloadUrl, getPaper, isApiError, papersByCourse } from "../lib/api";
import type { Paper } from "../lib/types";
import PaperRow from "../components/PaperRow";
import { colors, grouped, type } from "../theme/ios";

function formatSize(bytes: number) {
  return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} KB`;
}

/** Primary action: scales the instant it's touched, springs back without bounce. */
function OpenButton({ onPress, busy }: { onPress: () => void; busy: boolean }) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Open paper"
      onPressIn={() => {
        if (!reducedMotion) scale.value = withTiming(0.97, { duration: 100 });
      }}
      onPressOut={() => {
        if (!reducedMotion) scale.value = withSpring(1, { dampingRatio: 1, duration: 300 });
      }}
    >
      <Animated.View style={[styles.openButton, style]}>
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Feather name="book-open" size={18} color="#FFFFFF" />
            <Text style={styles.openText}>Open paper</Text>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

export default function PaperScreen() {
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

  async function open(p: Paper) {
    if (opening) return;
    try {
      setOpening(p.id);
      const { url } = await getDownloadUrl(p.id);
      // iOS renders PDFs in the in-app browser; Android hands them to a PDF viewer.
      if (Platform.OS === "ios") await WebBrowser.openBrowserAsync(url);
      else await Linking.openURL(url);
    } catch (e) {
      Alert.alert("Couldn't open paper", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setOpening(null);
    }
  }

  const sittings = others.data ?? (paper ? [paper] : []);

  return (
    <>
      <Stack.Screen options={{ title: paper?.courseCode ?? "Paper" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        {paperQuery.isPending ? (
          <ActivityIndicator style={{ marginTop: 60 }} color={colors.tint} />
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
              <OpenButton onPress={() => void open(paper)} busy={opening === paper.id} />
            </View>

            <View style={styles.sectionTitle}>
              <Text style={type.title3} accessibilityRole="header">
                All sittings
              </Text>
              {others.data ? (
                <Text style={type.footnote}>
                  {others.data.length} {others.data.length === 1 ? "paper" : "papers"} for {paper.courseCode}
                </Text>
              ) : null}
            </View>
            {sittings.map((p, i) => (
              <PaperRow
                key={p.id}
                paper={p}
                showCourse={false}
                first={i === 0}
                last={i === sittings.length - 1}
                current={p.id === paper.id}
                busy={opening === p.id && p.id !== paper.id}
                onPress={() =>
                  p.id === paper.id ? void open(p) : router.replace(`/papers/${p.id}` as Href)
                }
              />
            ))}
            {others.isPending && courseCode ? (
              <ActivityIndicator style={{ marginTop: 16 }} color={colors.tint} />
            ) : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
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
  openButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.tint,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  openText: { color: "#FFFFFF", fontSize: 17, fontWeight: "600" },
  sectionTitle: { paddingHorizontal: grouped.inset + 4, paddingTop: 28, paddingBottom: 10, gap: 2 },
  message: { alignItems: "center", paddingHorizontal: 40, paddingTop: 80 },
});
