import React, { useState } from "react";
import { Alert, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Feather, Ionicons } from "@expo/vector-icons";
import { type Href, Stack, useRouter } from "expo-router";
import { getDownloadUrl } from "../lib/api";
import type { MyUpload, PaperStatus } from "../lib/types";
import { useMyUploads } from "../lib/upload";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";
import LogoLoader from "../components/LogoLoader";
import UploadSheet from "../components/UploadSheet";
import { usePullRefresh } from "../lib/use-pull-refresh";

/*
 * Me › My Uploads. Inset-grouped list of what this student has shared, with the
 * review status on each row so it's always clear where an upload stands:
 * Pending → in review, Published → in search for everyone, Not approved → with the reason.
 */

const KIND_LABEL = { exam: "Exam", cat: "CAT", other: "Other" } as const;

function StatusPill({ status }: { status: PaperStatus }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { label, color } =
    status === "approved"
      ? { label: "Published", color: colors.success }
      : status === "pending"
        ? { label: "Pending", color: colors.warning }
        : { label: "Not approved", color: colors.destructive };
  return (
    <View style={[styles.pill, { borderColor: color }]}>
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

function UploadRow({ upload, first, last, onPress }: { upload: MyUpload; first: boolean; last: boolean; onPress: () => void }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const meta = [upload.sitting, KIND_LABEL[upload.kind]].filter(Boolean).join(" · ");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${upload.courseCode ?? ""} ${upload.courseName}, ${meta}, ${
        upload.status === "approved" ? "published" : upload.status === "pending" ? "pending review" : "not approved"
      }`}
      style={({ pressed }) => [styles.row, first && styles.first, last && styles.last, pressed && { backgroundColor: colors.cellPressed }]}
    >
      <View style={[styles.rowBody, !last && styles.separator]}>
        <View style={{ flex: 1, gap: 2 }}>
          {upload.courseCode ? <Text style={styles.code}>{upload.courseCode}</Text> : null}
          <Text style={type.body} numberOfLines={2}>
            {upload.courseName}
          </Text>
          <Text style={type.footnote}>{meta}</Text>
          {upload.status === "rejected" && upload.reviewNote ? (
            <Text style={[type.footnote, { color: colors.destructive, marginTop: 2 }]}>{upload.reviewNote}</Text>
          ) : null}
        </View>
        <StatusPill status={upload.status} />
        <Feather name="chevron-right" size={20} color={colors.tertiaryLabel} />
      </View>
    </Pressable>
  );
}

export default function MyUploadsScreen() {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const uploads = useMyUploads();
  const pull = usePullRefresh(uploads.refetch);
  const [uploading, setUploading] = useState(false);
  const list = uploads.data ?? [];
  const pending = list.filter((u) => u.status === "pending").length;

  async function open(u: MyUpload) {
    if (u.status === "approved") {
      router.push(`/papers/${u.id}` as Href);
      return;
    }
    // Not in search yet: open the file so the uploader can check it.
    try {
      const { url } = await getDownloadUrl(u.id);
      if (Platform.OS === "ios") await WebBrowser.openBrowserAsync(url);
      else await Linking.openURL(url);
    } catch {
      Alert.alert("Couldn't open the file", "Check your connection and try again.");
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "My Uploads",
          headerRight: () => (
            <Pressable
              onPress={() => setUploading(true)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Upload a paper"
              style={({ pressed }) => pressed && { opacity: 0.5 }}
            >
              <Ionicons name="add" size={28} color={colors.tint} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 40, flexGrow: 1 }}
        refreshControl={<RefreshControl {...pull} />}
      >
        {uploads.isPending ? (
          <LogoLoader size={56} style={{ marginTop: 80 }} label="Loading your uploads" />
        ) : uploads.isError && !list.length ? (
          <View style={styles.empty}>
            <Feather name="wifi-off" size={36} color={colors.tertiaryLabel} />
            <Text style={[type.title3, styles.center, { marginTop: 12 }]}>Couldn&apos;t load your uploads</Text>
            <Pressable onPress={() => void uploads.refetch()} hitSlop={8} style={{ marginTop: 14 }}>
              <Text style={[type.headline, { color: colors.tint }]}>Try again</Text>
            </Pressable>
          </View>
        ) : !list.length ? (
          <View style={styles.empty}>
            <Ionicons name="cloud-upload-outline" size={48} color={colors.tint} />
            <Text style={[type.title3, styles.center, { marginTop: 12 }]}>Share a past paper</Text>
            <Text style={[type.subheadline, styles.center, { marginTop: 6 }]}>
              Got an exam or CAT that isn&apos;t on MyExamHub? Upload it and help every student in your course.
            </Text>
            <Pressable
              onPress={() => setUploading(true)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.cta, pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }]}
            >
              <Text style={styles.ctaText}>Upload a Paper</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.sectionHeader}>
              {pending ? `${pending} waiting for review` : `${list.length} ${list.length === 1 ? "upload" : "uploads"}`}
            </Text>
            {list.map((u, i) => (
              <UploadRow key={u.id} upload={u} first={i === 0} last={i === list.length - 1} onPress={() => void open(u)} />
            ))}
            <Text style={styles.sectionFooter}>
              Pending uploads are checked by the MyExamHub team. Once published, every student can find them in search.
            </Text>
          </>
        )}
      </ScrollView>
      <UploadSheet visible={uploading} onClose={() => setUploading(false)} />
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) =>
  StyleSheet.create({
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
    rowBody: { minHeight: 64, flexDirection: "row", alignItems: "center", paddingRight: 12, paddingVertical: 10, gap: 10 },
    separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
    code: { fontSize: 13, fontWeight: "600", color: colors.tint },
    pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
    pillText: { fontSize: 12, fontWeight: "600" },
    empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40, paddingTop: 80 },
    center: { textAlign: "center" },
    cta: {
      marginTop: 20,
      backgroundColor: colors.tint,
      borderRadius: 12,
      paddingHorizontal: 22,
      paddingVertical: 13,
    },
    ctaText: { color: colors.onTint, fontSize: 17, fontWeight: "600" },
  });
