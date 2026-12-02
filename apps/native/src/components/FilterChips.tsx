import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { PaperFilters, SearchFacets } from "../lib/api";
import type { PaperKind } from "../lib/types";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

const KIND_LABEL: Record<PaperKind, string> = { exam: "Exams", cat: "CATs", other: "Other" };

/** A capsule that highlights on touch-down and fills with the tint when selected. */
export function Chip({
  label,
  count,
  selected,
  onPress,
  dot,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
  /** Small tint dot, e.g. "this paper's year". */
  dot?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={count !== undefined ? `${label}, ${count} papers` : label}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && { opacity: 0.6, transform: [{ scale: 0.96 }] },
      ]}
    >
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
      {count !== undefined ? (
        <Text style={[styles.chipCount, selected && styles.chipCountSelected]}>{count.toLocaleString()}</Text>
      ) : null}
      {selected ? <Ionicons name="close" size={13} color="#FFFFFF" style={{ marginRight: -3 }} /> : null}
      {dot && !selected ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
    </Pressable>
  );
}

export function ChipRow({ children, label }: { children: React.ReactNode; label: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel={label}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

/**
 * Type + year chips on one row, programmes on a second. Counts come from the
 * server with the other filters applied; a chip with nothing behind it is
 * hidden unless it's the selected one (so it can always be turned off).
 */
export default function FilterChips({
  facets,
  filters,
  onChange,
}: {
  facets: SearchFacets | undefined;
  filters: PaperFilters;
  onChange: (next: PaperFilters) => void;
}) {
  const { type, colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (!facets) return null;

  const toggle = <K extends keyof PaperFilters>(key: K, value: PaperFilters[K]) =>
    onChange({ ...filters, [key]: filters[key] === value ? undefined : value });

  const kinds = facets.kind.length > 1 || filters.kind ? facets.kind : [];
  const missingKind = filters.kind && !kinds.some((k) => k.value === filters.kind) ? filters.kind : null;
  const missingYear =
    filters.year !== undefined && !facets.year.some((y) => y.value === filters.year) ? filters.year : null;
  const missingPrefix =
    filters.prefix && !facets.prefix.some((p) => p.value === filters.prefix) ? filters.prefix : null;
  const showPrefixes = facets.prefix.length > 1 || !!filters.prefix;
  const active = Boolean(filters.kind || filters.year !== undefined || filters.prefix);

  return (
    <View style={styles.wrap}>
      <ChipRow label="Type and year">
        {kinds.map((k) => (
          <Chip
            key={k.value}
            label={KIND_LABEL[k.value]}
            count={k.count}
            selected={filters.kind === k.value}
            onPress={() => toggle("kind", k.value)}
          />
        ))}
        {missingKind ? <Chip label={KIND_LABEL[missingKind]} count={0} selected onPress={() => toggle("kind", missingKind)} /> : null}
        {kinds.length > 0 || missingKind ? <View style={styles.divider} /> : null}
        {missingYear !== null ? (
          <Chip label={String(missingYear)} count={0} selected onPress={() => toggle("year", missingYear)} />
        ) : null}
        {facets.year.map((y) => (
          <Chip
            key={y.value}
            label={String(y.value)}
            count={y.count}
            selected={filters.year === y.value}
            onPress={() => toggle("year", y.value)}
          />
        ))}
      </ChipRow>
      {showPrefixes ? (
        <ChipRow label="Programme">
          {missingPrefix ? <Chip label={missingPrefix} count={0} selected onPress={() => toggle("prefix", missingPrefix)} /> : null}
          {facets.prefix.map((p) => (
            <Chip
              key={p.value}
              label={p.value}
              count={p.count}
              selected={filters.prefix === p.value}
              onPress={() => toggle("prefix", p.value)}
            />
          ))}
        </ChipRow>
      ) : null}
      {active ? (
        <Pressable
          onPress={() => onChange({})}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.clear, pressed && { opacity: 0.5 }]}
        >
          <Text style={[type.subheadline, { color: colors.tint, fontWeight: "600" }]}>Clear filters</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: Colors, _type: TextStyles) =>
  StyleSheet.create({
    wrap: { paddingTop: 4, paddingBottom: 6, gap: 8 },
    row: { paddingHorizontal: grouped.inset, gap: 8, alignItems: "center" },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      height: 34,
      paddingHorizontal: 14,
      borderRadius: 17,
      backgroundColor: colors.cell,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.separator,
    },
    chipSelected: { backgroundColor: colors.tint, borderColor: colors.tint },
    chipLabel: { fontSize: 15, fontWeight: "600", color: colors.label, letterSpacing: -0.2 },
    chipLabelSelected: { color: "#FFFFFF" },
    chipCount: { fontSize: 13, color: colors.secondaryLabel, fontVariant: ["tabular-nums"] },
    chipCountSelected: { color: "rgba(255,255,255,0.8)" },
    dot: { position: "absolute", top: 2, right: 6, width: 7, height: 7, borderRadius: 3.5 },
    divider: { width: StyleSheet.hairlineWidth, height: 20, backgroundColor: colors.separator, marginHorizontal: 2 },
    clear: { alignSelf: "flex-start", marginLeft: grouped.inset + 4 },
  });
