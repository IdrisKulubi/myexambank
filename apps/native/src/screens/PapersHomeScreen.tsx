import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  useWindowDimensions,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { type Href, Stack, useRouter } from "expo-router";
import { authClient } from "../lib/auth-client";
import { listPapers, searchWithFacets, type PaperFilters } from "../lib/api";
import { LIBRARY_TOTALS } from "../lib/demo-papers";
import { sortTitle } from "../lib/paper-sort";
import type { Paper } from "../lib/types";
import PaperRow from "../components/PaperRow";
import FilterBar from "../components/FilterBar";
import FadingScrollBox from "../components/FadingScrollBox";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import LogoLoader from "../components/LogoLoader";
import OfflineBanner from "../components/OfflineBanner";
import SavedPapersSheet from "../components/SavedPapersSheet";
import UploadSheet from "../components/UploadSheet";
import { FeatureRequestSheet } from "../components/FeatureRequestPrompt";
import ReportProblemSheet from "../components/ReportProblemSheet";
import AddMenu, { type AnchorRect } from "../components/AddMenu";
import { useSavedPapers } from "../lib/saved";
import { useIsOnline } from "../lib/connectivity";
import { usePullRefresh } from "../lib/use-pull-refresh";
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

/** Opens the "+" menu. Dips on touch-down so the press registers instantly. */
function UploadButton({ onPress }: { onPress: (rect: AnchorRect) => void }) {
  const { colors } = useTheme();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  return (
    <Pressable
      ref={ref}
      onPress={() =>
        ref.current?.measureInWindow((x, y, width, height) => onPress({ x, y, width, height }))
      }
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Upload, request a feature or raise a concern"
      accessibilityHint="Opens a menu to upload a paper, request a feature or report a problem"
      style={({ pressed }) => pressed && { opacity: 0.6, transform: [{ scale: 0.92 }] }}
    >
      <Ionicons name="add" size={28} color={colors.tint} />
    </Pressable>
  );
}

const KIND_TITLE = { exam: "Exams", cat: "CATs", other: "Other papers" } as const;

/** "BBT · CATs · 2024" for the active filters. */
function describeFilters(f: PaperFilters) {
  return [f.prefix, f.kind ? KIND_TITLE[f.kind] : null, f.year ? String(f.year) : null].filter(Boolean).join(" · ");
}

function matchesFilters(p: Paper, f: PaperFilters) {
  return (
    (!f.kind || p.kind === f.kind) &&
    (f.year === undefined || p.year === f.year) &&
    (!f.prefix || p.coursePrefix === f.prefix)
  );
}

/** Height of the floating tab bar (above the home-indicator inset). */
const TAB_BAR = 64;

/**
 * Search / filter results in one card that scrolls inside itself, with the
 * same soft edges as the subject list: the title, search field and filter
 * pills stay put above it.
 *
 * The card runs to the bottom of the screen and passes under the floating
 * tab bar (as iOS lists do), with bottom padding so the last row can scroll
 * clear of the bar. Its top is re-measured once the large title and search
 * field have settled, since the first layout pass reports it too low.
 */
function ResultsBox({ papers, onOpen }: { papers: Paper[]; onOpen: (p: Paper) => void }) {
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [top, setTop] = useState<number | null>(null);

  function measure() {
    ref.current?.measureInWindow((_x, y) => {
      if (y > 0) setTop((prev) => (prev !== null && Math.abs(prev - y) < 1 ? prev : y));
    });
  }
  useEffect(() => {
    const t1 = setTimeout(measure, 120);
    const t2 = setTimeout(measure, 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const cardHeight = Math.max(320, height - (top ?? height * 0.3) - Math.max(bottom * 0.5, 8));
  return (
    <View ref={ref} collapsable={false} onLayout={measure}>
      <FadingScrollBox
        maxHeight={cardHeight}
        style={{ height: cardHeight }}
        fade={64}
        contentContainerStyle={{ paddingBottom: bottom + TAB_BAR + 12 }}
      >
        {papers.map((p, i) => (
          <PaperRow
            key={p.id}
            paper={p}
            inset={false}
            first={i === 0}
            last={i === papers.length - 1}
            onPress={() => onOpen(p)}
            onOpenFromMenu={() => onOpen(p)}
          />
        ))}
      </FadingScrollBox>
    </View>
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
  const [requesting, setRequesting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [addMenu, setAddMenu] = useState<AnchorRect | null>(null);
  const [filters, setFilters] = useState<PaperFilters>({});
  const query = useDebounced(search.trim());
  const online = useIsOnline();
  const filtering = Boolean(filters.kind || filters.year !== undefined || filters.prefix);
  // A chosen order swaps the paged "Latest papers" list for a sorted result list.
  const searching = !!query || filtering || !!filters.sort;

  // One request gives the results and the chip counts. With no query or filter it
  // only fetches the counts (limit 1); the "Latest papers" list below pages itself.
  const results = useQuery({
    queryKey: [
      "papers",
      "search",
      query,
      filters.kind ?? null,
      filters.year ?? null,
      filters.prefix ?? null,
      filters.sort ?? null,
    ],
    queryFn: () => searchWithFacets({ q: query || undefined, ...filters, limit: searching ? 50 : 1 }),
    placeholderData: keepPreviousData, // chips and list stay put while the next answer loads
    enabled: online || searching,
  });
  const recent = useInfiniteQuery({
    queryKey: ["papers", "recent"],
    queryFn: ({ pageParam }) => listPapers(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  // Spinner only for a pull the student made (see usePullRefresh): a background
  // refetch on launch used to drag the large "Papers" title over the search bar.
  const pull = usePullRefresh(() => Promise.all([recent.refetch(), results.refetch()])); // filter counts too

  const recentPapers = useMemo(() => recent.data?.pages.flatMap((p) => p.papers) ?? [], [recent.data]);
  const active = searching ? results : recent;

  // Offline search: filter the papers saved on this phone instead of showing an error.
  const offlineSearch = searching && !online && (!results.data || results.isPlaceholderData);
  const localMatches = useMemo(() => {
    if (!offlineSearch) return [];
    const q = query.toLowerCase();
    return recentPapers.filter(
      (p) =>
        matchesFilters(p, filters) &&
        (!q || [p.courseCode, p.courseName, p.sitting].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [offlineSearch, query, filters, recentPapers]);
  const found = results.data?.papers;
  const data: Paper[] = searching ? (offlineSearch ? localMatches : (found ?? [])) : recentPapers;
  const filterLabel = describeFilters(filters);
  const boxed = searching && data.length > 0;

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

  const resultDetail = found
    ? `${found.length}${found.length === 50 ? "+" : ""} ${found.length === 1 ? "paper" : "papers"}${query ? ` for “${query}”` : ""}${query && filterLabel ? ` · ${filterLabel}` : ""}${filters.sort ? ` · ${sortTitle(filters.sort)}` : ""}`
    : undefined;
  const header = searching ? (
    <SectionTitle
      title={query ? "Results" : filterLabel || "All papers"}
      detail={offlineSearch ? `${localMatches.length} saved on this phone` : resultDetail}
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
        title={query ? `No results for “${query}”` : "No papers match these filters"}
        body={
          filtering
            ? "Try removing a filter."
            : "Try the course code, like BCM 2206, or part of the course name."
        }
        action={filtering ? { label: "Clear filters", onPress: () => setFilters({ sort: filters.sort }) } : undefined}
      />
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: "Papers",
          // The "+" menu (upload / request / concern) sits alone on the left; Saved and the account stay together on the right.
          headerLeft: () => (
            <UploadButton onPress={setAddMenu} />
          ),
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
            // Colour the native bar from our theme. Left to iOS, it follows the
            // system appearance, so with the app forced to Dark on a Light phone
            // (or the reverse) students got black text on a dark field.
            textColor: colors.label,
            barTintColor: colors.fill,
            tintColor: colors.tint,
            hintTextColor: colors.secondaryLabel,
            headerIconColor: colors.secondaryLabel,
            onChangeText: (e) => setSearch(e.nativeEvent.text),
            onCancelButtonPress: () => setSearch(""),
          },
        }}
      />
      <FlatList
        // Results live in their own scrolling card (ResultsBox); the latest list pages normally.
        data={boxed ? [] : data}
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
            {online ? (
              <FilterBar
                facets={results.data?.facets}
                unavailable={!results.isFetching && !results.data?.facets}
                filters={filters}
                searching={!!query}
                onChange={setFilters}
              />
            ) : null}
            {header}
            {boxed ? (
              <ResultsBox papers={data} onOpen={(p) => router.push(`/papers/${p.id}` as Href)} />
            ) : null}
          </>
        }
        ListEmptyComponent={boxed ? undefined : (empty ?? undefined)}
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
            <RefreshControl {...pull} />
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
      <AddMenu
        anchor={addMenu}
        onClose={() => setAddMenu(null)}
        onPick={(a) =>
          a === "upload" ? setUploading(true) : a === "request" ? setRequesting(true) : setReporting(true)
        }
      />
      <FeatureRequestSheet visible={requesting} onClose={() => setRequesting(false)} />
      <ReportProblemSheet visible={reporting} onClose={() => setReporting(false)} />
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
