import React, { useMemo, useRef, useState } from "react";
import {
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
import { Feather, Ionicons } from "@expo/vector-icons";
import type { PaperFilters, PaperSort, SearchFacets } from "../lib/api";
import { sortLabel } from "../lib/paper-sort";
import SortMenu from "./SortMenu";
import type { AnchorRect } from "./AddMenu";
import { rememberSubject, useRecentSubjects } from "../lib/recent-subjects";
import LogoLoader from "./LogoLoader";
import FadingScrollBox from "./FadingScrollBox";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * First-screen filters for Papers.
 *
 * A row of pills under the search field: Subject ▾  Year ▾  CATs. Nothing to
 * type first: tap a pill, pick, and the list below becomes those papers.
 *  - Subject and Year open a sheet. Picking dismisses it at once (single choice,
 *    like iOS pickers), so it's two taps from the home screen to a filtered list.
 *  - A set pill fills with the tint and shows its value; its ✕ clears just that.
 *  - Counts come from the server with the other filters applied, so every option
 *    shows exactly how many papers it leads to, and dead ends never appear.
 *  - "Subject" is the letters at the start of a course code (BBT in BBT 3101).
 *    Students' units span several (BBT, ICS, MAT…), so recent picks sit on top.
 *  - Sort sits at the end of the row and opens a pull-down (SortMenu). It
 *    orders the list rather than narrowing it, so it never fills with the tint
 *    and Clear leaves it alone; its pill always names the current order.
 */

const ANDROID_TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

type Sheet = "subject" | "year" | null;

function Pill({
  label,
  value,
  onPress,
  onClear,
  accessibilityLabel,
  chevron = true,
}: {
  label: string;
  /** Off for chips that pick straight away (Recent) rather than open a list. */
  chevron?: boolean;
  /** Shown instead of the label when set; the pill fills with the tint. */
  value?: string;
  onPress: () => void;
  onClear?: () => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const set = value !== undefined;
  return (
    <View style={[styles.pill, set && styles.pillSet]}>
      <Pressable
        onPress={onPress}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={set ? `${accessibilityLabel}: ${value}` : accessibilityLabel}
        accessibilityHint={chevron ? "Opens a list to choose from" : undefined}
        style={({ pressed }) => [styles.pillMain, pressed && { opacity: 0.55 }]}
      >
        <Text style={[styles.pillText, set && styles.pillTextSet]} numberOfLines={1}>
          {set ? value : label}
        </Text>
        {!set && chevron ? <Feather name="chevron-down" size={15} color={colors.secondaryLabel} /> : null}
      </Pressable>
      {set && onClear ? (
        <Pressable
          onPress={onClear}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Clear ${label.toLowerCase()}`}
          style={({ pressed }) => [styles.pillClear, pressed && { opacity: 0.55 }]}
        >
          <Ionicons name="close-circle" size={17} color="rgba(255,255,255,0.9)" />
        </Pressable>
      ) : null}
    </View>
  );
}

function Toggle({ label, on, count, onPress }: { label: string; on: boolean; count?: number; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={count !== undefined ? `${label}, ${count} papers` : label}
      style={({ pressed }) => [styles.pill, styles.pillMain, on && styles.pillSet, pressed && { opacity: 0.55 }]}
    >
      <Text style={[styles.pillText, on && styles.pillTextSet]}>{label}</Text>
      {count !== undefined ? <Text style={[styles.pillCount, on && { color: "rgba(255,255,255,0.8)" }]}>{count}</Text> : null}
    </Pressable>
  );
}

/** "⇅ Newest ⌄" — opens the Sort pull-down from where it sits. */
function SortPill({
  sort,
  searching,
  onOpen,
}: {
  sort: PaperSort | undefined;
  searching: boolean;
  onOpen: (rect: AnchorRect) => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ref = useRef<React.ComponentRef<typeof Pressable>>(null);
  const chosen = sort !== undefined && !(sort === "newest" && !searching);
  const current = sortLabel(sort, searching);
  return (
    <Pressable
      ref={ref}
      onPress={() => ref.current?.measureInWindow((x, y, width, height) => onOpen({ x, y, width, height }))}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`Sort by: ${current}`}
      accessibilityHint="Opens a menu to change the order"
      style={({ pressed }) => [
        styles.pill,
        styles.pillMain,
        chosen && { borderColor: colors.tint },
        pressed && { opacity: 0.55, transform: [{ scale: 0.97 }] },
      ]}
    >
      <Ionicons name="swap-vertical" size={15} color={chosen ? colors.tint : colors.secondaryLabel} />
      <Text style={[styles.pillText, chosen && { color: colors.tint }]} numberOfLines={1}>
        {current}
      </Text>
      <Feather name="chevron-down" size={15} color={chosen ? colors.tint : colors.secondaryLabel} />
    </Pressable>
  );
}

/** Grabber-free sheet shell matching the app's other sheets (close button + large title). */
function SheetShell({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.sheetTop}>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [styles.close, pressed && { opacity: 0.6, transform: [{ scale: 0.94 }] }]}
          >
            <Feather name="x" size={22} color={colors.label} />
          </Pressable>
        </View>
        <Text style={styles.sheetTitle} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
        {children}
      </View>
    </Modal>
  );
}

/** One row inside the subject card (the card supplies the rounding). */
function CheckRow({
  title,
  detail,
  selected,
  last,
  onPress,
}: {
  title: string;
  detail?: string;
  selected: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.cellPressed }]}
    >
      <View style={[styles.rowBody, !last && styles.separator]}>
        <Text style={[type.body, { fontWeight: "600", flex: 1 }]}>{title}</Text>
        {detail ? <Text style={type.subheadline}>{detail}</Text> : null}
        <View style={{ width: 22, alignItems: "flex-end" }}>
          {selected ? <Ionicons name="checkmark" size={20} color={colors.tint} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

function Unavailable() {
  const { type } = useTheme();
  return (
    <Text style={[type.subheadline, { textAlign: "center", marginTop: 40, paddingHorizontal: 40 }]}>
      Couldn't load the options. Check your connection, then pull down on Papers to refresh.
    </Text>
  );
}

/**
 * Subject picker. The title, search and Recent stay put; the full list scrolls
 * inside one rounded card whose top and bottom rims shade as rows slide under
 * them (FadingScrollBox), so the card never grows past the sheet.
 */
function SubjectSheet({
  visible,
  facets,
  unavailable,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  facets: SearchFacets | undefined;
  unavailable: boolean;
  selected: string | undefined;
  onPick: (code: string | undefined) => void;
  onClose: () => void;
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const recent = useRecentSubjects();
  const [find, setFind] = useState("");
  const all = useMemo(() => facets?.prefix ?? [], [facets]);
  const q = find.trim().toUpperCase();
  const shown = q ? all.filter((s) => s.value.includes(q)) : all;
  const recentShown = q
    ? []
    : recent.map((code) => all.find((s) => s.value === code)).filter((s): s is NonNullable<typeof s> => !!s);

  function pick(code: string | undefined) {
    if (code) rememberSubject(code);
    onPick(code);
    setFind("");
    onClose();
  }

  return (
    <SheetShell
      visible={visible}
      title="Subject"
      subtitle="The letters at the start of a course code, like BBT in BBT 3101."
      onClose={() => {
        setFind("");
        onClose();
      }}
    >
      <View style={styles.findField}>
        <Feather name="search" size={16} color={colors.secondaryLabel} />
        <TextInput
          value={find}
          onChangeText={setFind}
          placeholder="Find a subject"
          placeholderTextColor={colors.tertiaryLabel}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="search"
          style={styles.findInput}
          accessibilityLabel="Find a subject"
        />
        {find ? (
          <Pressable onPress={() => setFind("")} hitSlop={8} accessibilityLabel="Clear">
            <Ionicons name="close-circle" size={17} color={colors.tertiaryLabel} />
          </Pressable>
        ) : null}
      </View>

      {!facets ? (
        unavailable ? <Unavailable /> : <LogoLoader size={40} style={{ marginTop: 40 }} label="Loading subjects" />
      ) : (
        <>
          {recentShown.length ? (
            <>
              <Text style={styles.sectionHeader}>RECENT</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.recentRow}
                // A ScrollView flex-shrinks by default; under the scrolling list it was
                // squeezed until the chips were cut in half.
                style={{ flexGrow: 0, flexShrink: 0 }}
              >
                {recentShown.map((s) => (
                  <Pill
                    key={s.value}
                    label={s.value}
                    value={s.value === selected ? s.value : undefined}
                    accessibilityLabel={`${s.value}, ${s.count} papers`}
                    onPress={() => pick(s.value)}
                    chevron={false}
                  />
                ))}
              </ScrollView>
            </>
          ) : null}

          <View style={styles.listHead}>
            <Text style={type.footnote}>{q ? "MATCHES" : "ALL SUBJECTS"}</Text>
            {selected && !q ? (
              <Pressable onPress={() => pick(undefined)} hitSlop={8} accessibilityRole="button">
                <Text style={[type.footnote, { color: colors.tint, fontWeight: "600" }]}>Any subject</Text>
              </Pressable>
            ) : null}
          </View>

          {shown.length ? (
            <FadingScrollBox maxHeight={10000} fade={64} style={styles.listBox}>
              {shown.map((s, i) => (
                <CheckRow
                  key={s.value}
                  title={s.value}
                  detail={`${s.count.toLocaleString()} ${s.count === 1 ? "paper" : "papers"}`}
                  selected={s.value === selected}
                  last={i === shown.length - 1}
                  onPress={() => pick(s.value)}
                />
              ))}
            </FadingScrollBox>
          ) : (
            <Text style={[type.subheadline, { textAlign: "center", marginTop: 32 }]}>
              No subject matches “{find}”.
            </Text>
          )}
        </>
      )}
    </SheetShell>
  );
}

function YearSheet({
  visible,
  facets,
  unavailable,
  selected,
  onPick,
  onClose,
}: {
  visible: boolean;
  facets: SearchFacets | undefined;
  unavailable: boolean;
  selected: number | undefined;
  onPick: (year: number | undefined) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const years = facets?.year ?? [];

  function pick(y: number | undefined) {
    onPick(y);
    onClose();
  }

  return (
    <SheetShell visible={visible} title="Year" subtitle="When the paper was sat." onClose={onClose}>
      {!facets ? (
        unavailable ? <Unavailable /> : <LogoLoader size={40} style={{ marginTop: 40 }} label="Loading years" />
      ) : (
        <FadingScrollBox
          maxHeight={10000}
          fade={64}
          surface={colors.groupedBackground}
          style={styles.gridBox}
          contentContainerStyle={styles.grid}
        >
          {selected !== undefined ? (
            <Pressable
              onPress={() => pick(undefined)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.tile, styles.tileWide, pressed && styles.tilePressed]}
            >
              <Text style={[styles.tileYear, { fontSize: 17 }]}>Any year</Text>
            </Pressable>
          ) : null}
          {years.map((y) => {
            const on = y.value === selected;
            return (
              <Pressable
                key={y.value}
                onPress={() => pick(y.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${y.value}, ${y.count} papers`}
                style={({ pressed }) => [styles.tile, on && { backgroundColor: colors.tint }, pressed && styles.tilePressed]}
              >
                <Text style={[styles.tileYear, on && { color: "#FFFFFF" }]}>{y.value}</Text>
                <Text style={[styles.tileCount, on && { color: "rgba(255,255,255,0.85)" }]}>
                  {y.count.toLocaleString()} {y.count === 1 ? "paper" : "papers"}
                </Text>
              </Pressable>
            );
          })}
        </FadingScrollBox>
      )}
    </SheetShell>
  );
}

export default function FilterBar({
  facets,
  unavailable = false,
  filters,
  searching = false,
  onChange,
}: {
  facets: SearchFacets | undefined;
  /** The counts failed to load (offline, or a server without filter support). */
  unavailable?: boolean;
  filters: PaperFilters;
  /** A search query is typed (adds "Best match" to Sort). */
  searching?: boolean;
  onChange: (next: PaperFilters) => void;
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [sortAnchor, setSortAnchor] = useState<AnchorRect | null>(null);
  const set = (patch: PaperFilters) => onChange({ ...filters, ...patch });
  const cats = facets?.kind.find((k) => k.value === "cat")?.count;
  const showCats = !!filters.kind || (cats ?? 0) > 0;
  const active = Boolean(filters.prefix || filters.year !== undefined || filters.kind);

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.bar}
        accessibilityLabel="Filters"
      >
        <Feather name="sliders" size={16} color={active ? colors.tint : colors.secondaryLabel} style={{ marginRight: 2 }} />
        <Pill
          label="Subject"
          value={filters.prefix}
          accessibilityLabel="Subject"
          onPress={() => setSheet("subject")}
          onClear={() => set({ prefix: undefined })}
        />
        <Pill
          label="Year"
          value={filters.year !== undefined ? String(filters.year) : undefined}
          accessibilityLabel="Year"
          onPress={() => setSheet("year")}
          onClear={() => set({ year: undefined })}
        />
        {showCats ? (
          <Toggle
            label="CATs"
            on={filters.kind === "cat"}
            count={filters.kind === "cat" ? undefined : cats}
            onPress={() => set({ kind: filters.kind === "cat" ? undefined : "cat" })}
          />
        ) : null}
        {active ? (
          <Pressable
            onPress={() => onChange({ sort: filters.sort })}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => [{ paddingHorizontal: 6 }, pressed && { opacity: 0.5 }]}
          >
            <Text style={[type.subheadline, { color: colors.tint, fontWeight: "600" }]}>Clear</Text>
          </Pressable>
        ) : null}
        {/* Pushes Sort to the far end when the row has room; it just scrolls on when it doesn't. */}
        <View style={{ flexGrow: 1 }} />
        <SortPill sort={filters.sort} searching={searching} onOpen={setSortAnchor} />
      </ScrollView>

      <SortMenu
        anchor={sortAnchor}
        sort={filters.sort}
        searching={searching}
        onPick={(sort) => set({ sort })}
        onClose={() => setSortAnchor(null)}
      />

      <SubjectSheet
        visible={sheet === "subject"}
        facets={facets}
        unavailable={unavailable}
        selected={filters.prefix}
        onPick={(prefix) => set({ prefix })}
        onClose={() => setSheet(null)}
      />
      <YearSheet
        visible={sheet === "year"}
        facets={facets}
        unavailable={unavailable}
        selected={filters.year}
        onPick={(year) => set({ year })}
        onClose={() => setSheet(null)}
      />
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) =>
  StyleSheet.create({
    bar: { flexGrow: 1, paddingHorizontal: grouped.inset, paddingTop: 2, paddingBottom: 10, gap: 8, alignItems: "center" },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.cell,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.separator,
    },
    pillSet: { backgroundColor: colors.tint, borderColor: colors.tint },
    pillMain: { flexDirection: "row", alignItems: "center", gap: 4, height: 36, paddingHorizontal: 14 },
    pillClear: { height: 36, paddingRight: 10, paddingLeft: 0, justifyContent: "center" },
    pillText: { fontSize: 15, fontWeight: "600", color: colors.label, letterSpacing: -0.2 },
    pillTextSet: { color: "#FFFFFF" },
    pillCount: { fontSize: 13, color: colors.secondaryLabel, fontVariant: ["tabular-nums"] },

    sheet: { flex: 1, backgroundColor: colors.groupedBackground, paddingTop: ANDROID_TOP },
    sheetTop: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
    close: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.fill,
    },
    sheetTitle: {
      ...StyleSheet.flatten(type.largeTitle),
      letterSpacing: -0.4,
      paddingHorizontal: grouped.inset + 4,
      paddingTop: 6,
    },
    sheetSubtitle: {
      ...StyleSheet.flatten(type.footnote),
      paddingHorizontal: grouped.inset + 4,
      paddingTop: 2,
      paddingBottom: 12,
    },
    findField: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: grouped.inset,
      marginBottom: 6,
      paddingHorizontal: 12,
      height: 40,
      borderRadius: 12,
      backgroundColor: colors.fill,
    },
    findInput: { flex: 1, fontSize: 17, color: colors.label, paddingVertical: 0 },
    sectionHeader: {
      ...StyleSheet.flatten(type.footnote),
      paddingHorizontal: grouped.inset + 16,
      paddingTop: 18,
      paddingBottom: 6,
    },
    row: { backgroundColor: colors.cell, paddingLeft: 16 },
    listHead: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "space-between",
      paddingHorizontal: grouped.inset + 16,
      paddingTop: 18,
      paddingBottom: 6,
    },
    recentRow: { paddingHorizontal: grouped.inset, paddingVertical: 2, gap: 8 },
    // Fills the space left in the sheet and no more; the rows scroll inside it.
    listBox: { flexShrink: 1, marginBottom: 28 },
    rowBody: { flexDirection: "row", alignItems: "center", minHeight: 48, paddingRight: 14, gap: 10 },
    separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },

    grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: grouped.inset, paddingTop: 8, paddingBottom: 24 },
    // Same scroll-inside behaviour as the subject card, but the tiles sit on the sheet itself.
    gridBox: { flexShrink: 1, marginHorizontal: 0, borderRadius: 0, backgroundColor: "transparent", marginBottom: 20 },
    tile: {
      width: "31.2%",
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.cell,
      alignItems: "center",
    },
    tileWide: { width: "100%", paddingVertical: 12 },
    tilePressed: { opacity: 0.6, transform: [{ scale: 0.97 }] },
    tileYear: { fontSize: 22, fontWeight: "700", color: colors.label, letterSpacing: -0.3, fontVariant: ["tabular-nums"] },
    tileCount: { ...StyleSheet.flatten(type.footnote), marginTop: 2 },
  });
