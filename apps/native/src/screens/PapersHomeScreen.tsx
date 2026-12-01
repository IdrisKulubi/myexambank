import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type Href, Stack, useRouter } from "expo-router";
import { authClient } from "../lib/auth-client";
import { listPapers, searchPapers } from "../lib/api";
import { LIBRARY_TOTALS } from "../lib/demo-papers";
import type { Paper } from "../lib/types";
import PaperRow from "../components/PaperRow";
import LogoLoader from "../components/LogoLoader";
import OfflineBanner from "../components/OfflineBanner";
import SavedPapersSheet from "../components/SavedPapersSheet";
import UploadSheet from "../components/UploadSheet";
import { useSavedPapers } from "../lib/saved";
import { useIsOnline } from "../lib/connectivity";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * Papers (home) tab.
 *  - Native large title + native search field; on iOS 26 the header is Liquid
 *    Glass and content blurs softly as it scrolls under it (see header-options).
 *  - Content runs edge to edge; contentInsetAdjustmentBehavior keeps the first
 *    row below the large title and the last row above the tab bar.
 *  - Inset-grouped rows, highlight on touch-down, avatar → Me tab.
 */

function useDebounced<T>(value: T, ms = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function initials(name?: string | null) {
  return (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function AccountButton() {
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const user = session?.user;
  return (
    <Pressable
      onPress={() => router.navigate("/me" as Href)}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Your account"
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      {user?.image ? (
        <Image source={{ uri: user.image }} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, styles.avatarFallback]}>
          <Text style={styles.avatarText}>{initials(user?.name) || "?"}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Opens Saved Papers straight from the Papers tab; filled when something is saved. */
function SavedButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const { data } = useSavedPapers();
  const count = data?.length ?? 0;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={count ? `Saved papers, ${count}` : "Saved papers"}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      <Ionicons name={count ? "bookmark" : "bookmark-outline"} size={22} color={colors.tint} />
    </Pressable>
  );
}

/** Opens Upload a Paper. Dips on touch-down so the press registers instantly. */
function UploadButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Upload a paper"
      accessibilityHint="Opens a form to upload a PDF, Word file or photos"
      style={({ pressed }) => pressed && { opacity: 0.6, transform: [{ scale: 0.92 }] }}
    >
      <Ionicons name="add" size={28} color={colors.tint} />
    </Pressable>
  );
}

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  const { type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.sectionTitle}>
      <Text style={type.title2} accessibilityRole="header">
        {title}
      </Text>
      {detail ? <Text style={type.footnote}>{detail}</Text> : null}
    </View>
  );
}

function SkeletonRows() {
  const styles = useThemedStyles(makeStyles);
  return (
    <View accessibilityLabel="Loading papers">
      {Array.from({ length: 7 }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.skeletonRow,
            i === 0 && styles.first,
            i === 6 && styles.last,
          ]}
        >
          <View style={styles.skeletonIcon} />
          <View style={[styles.skeletonBody, i < 6 && styles.separator]}>
            <View style={[styles.skeletonLine, { width: 64 }]} />
            <View style={[styles.skeletonLine, { width: "70%", marginTop: 6 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Message({ icon, title, body, action }: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.message}>
      <Feather name={icon} size={36} color={colors.tertiaryLabel} />
      <Text style={[type.title3, { textAlign: "center", marginTop: 12 }]}>{title}</Text>
      {body ? <Text style={[type.subheadline, { textAlign: "center", marginTop: 4 }]}>{body}</Text> : null}
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={8} style={({ pressed }) => [{ marginTop: 14 }, pressed && { opacity: 0.5 }]}>
          <Text style={[type.headline, { color: colors.tint }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function PapersHomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const query = useDebounced(search.trim());

  const results = useQuery({
    queryKey: ["papers", "search", query],
    queryFn: () => searchPapers({ q: query }),
    enabled: !!query,
  });
  const recent = useInfiniteQuery({
    queryKey: ["papers", "recent"],
    queryFn: ({ pageParam }) => listPapers(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const recentPapers = useMemo(() => recent.data?.pages.flatMap((p) => p.papers) ?? [], [recent.data]);
  const searching = !!query;
  const online = useIsOnline();
  const active = searching ? results : recent;

  // Offline search: filter the papers saved on this phone instead of showing an error.
  const offlineSearch = searching && !online && !results.data;
  const localMatches = useMemo(() => {
    if (!offlineSearch) return [];
    const q = query.toLowerCase();
    return recentPapers.filter((p) =>
      [p.courseCode, p.courseName, p.sitting].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [offlineSearch, query, recentPapers]);
  const data: Paper[] = searching ? (offlineSearch ? localMatches : (results.data ?? [])) : recentPapers;

  const banner = (
    <OfflineBanner
      detail={
        searching
          ? "Searching only the papers saved on this phone."
          : recentPapers.length
            ? "Showing saved papers."
            : "Connect to the internet to load papers."
      }
    />
  );

  const header = searching ? (
    <SectionTitle
      title="Results"
      detail={offlineSearch ? `${localMatches.length} saved on this phone` : results.data ? `${results.data.length}${results.data.length === 50 ? "+" : ""} papers for “${query}”` : undefined}
    />
  ) : (
    <SectionTitle
      title="Latest papers"
      detail={`${LIBRARY_TOTALS.papers.toLocaleString()} papers across ${LIBRARY_TOTALS.courses.toLocaleString()} courses`}
    />
  );

  let empty: React.ReactElement | null = null;
  if (offlineSearch)
    empty = (
      <Message
        icon="search"
        title={`No saved results for “${query}”`}
        body="Connect to the internet to search the full library."
      />
    );
  else if (active.isPending && online) empty = <SkeletonRows />;
  else if (active.isPending)
    empty = (
      <Message
        icon="wifi-off"
        title="No saved papers yet"
        body="Open the app once with internet and recent papers will be available offline."
      />
    );
  else if (active.isError)
    empty = (
      <Message
        icon="wifi-off"
        title="Couldn't load papers"
        body="Check your connection and try again."
        action={{ label: "Try again", onPress: () => void active.refetch() }}
      />
    );
  else if (searching)
    empty = (
      <Message
        icon="search"
        title={`No results for “${query}”`}
        body="Try the course code, like BCM 2206, or part of the course name."
      />
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: "Papers",
          // Upload sits alone on the left; Saved and the account stay together on the right.
          headerLeft: () => <UploadButton onPress={() => setUploading(true)} />,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
              <SavedButton onPress={() => setShowSaved(true)} />
              <AccountButton />
            </View>
          ),
          headerSearchBarOptions: {
            placeholder: "Course code or name",
            autoCapitalize: "characters",
            hideWhenScrolling: false,
            onChangeText: (e) => setSearch(e.nativeEvent.text),
            onCancelButtonPress: () => setSearch(""),
          },
        }}
      />
      <FlatList
        data={data}
        keyExtractor={(p) => p.id}
        renderItem={({ item, index }) => (
          <PaperRow
            paper={item}
            first={index === 0}
            last={index === data.length - 1}
            onPress={() => router.push(`/papers/${item.id}` as Href)}
            onOpenFromMenu={() => router.push(`/papers/${item.id}` as Href)}
          />
        )}
        ListHeaderComponent={
          <>
            {banner}
            {header}
          </>
        }
        ListEmptyComponent={empty ?? undefined}
        ListFooterComponent={
          !searching && recent.isFetchingNextPage ? (
            <LogoLoader size={32} style={{ marginVertical: 20 }} label="Loading more papers" />
          ) : (
            <View style={{ height: 24 }} />
          )
        }
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (!searching && recent.hasNextPage && !recent.isFetchingNextPage) void recent.fetchNextPage();
        }}
        refreshControl={
          searching ? undefined : (
            <RefreshControl refreshing={recent.isRefetching} onRefresh={() => void recent.refetch()} />
          )
        }
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.groupedBackground }}
      />
      <SavedPapersSheet visible={showSaved} onClose={() => setShowSaved(false)} />
      <UploadSheet
        visible={uploading}
        onClose={() => setUploading(false)}
        onShowUploads={() => {
          setUploading(false);
          router.push("/me/uploads" as Href);
        }}
      />
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  avatar: { width: 32, height: 32, borderRadius: 16 },
  avatarFallback: { backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  sectionTitle: { paddingHorizontal: grouped.inset + 4, paddingTop: 8, paddingBottom: 10 },

  first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
  last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  skeletonRow: {
    marginHorizontal: grouped.inset,
    backgroundColor: colors.cell,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    minHeight: grouped.rowMinHeight + 6,
  },
  skeletonIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.fill, marginRight: 12 },
  skeletonBody: { flex: 1, alignSelf: "stretch", justifyContent: "center", paddingRight: 16 },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: colors.fill },

  message: { alignItems: "center", paddingHorizontal: 40, paddingTop: 48 },
});
