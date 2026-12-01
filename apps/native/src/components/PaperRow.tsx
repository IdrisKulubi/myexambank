import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useIsSaved } from "../lib/saved";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";
import type { Paper } from "../lib/types";

/**
 * One row of an inset-grouped list. The highlight appears the instant a finger
 * touches down (not on release) — apple-design skill §1.
 */
export default function PaperRow({
  paper,
  first,
  last,
  onPress,
  showCourse = true,
  current = false,
  busy = false,
  inset = true,
  onLongPress,
}: {
  onLongPress?: () => void;
  /** false when the row sits inside a container that already insets and rounds it. */
  inset?: boolean;
  paper: Paper;
  first: boolean;
  last: boolean;
  onPress: () => void;
  showCourse?: boolean;
  current?: boolean;
  busy?: boolean;
}) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const saved = useIsSaved(paper.id);
  const title = showCourse ? paper.courseName : (paper.sitting ?? paper.fileName);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityActions={onLongPress ? [{ name: "longpress", label: "Save or open options" }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "longpress") onLongPress?.();
      }}
      accessibilityRole="button"
      accessibilityLabel={[
        paper.courseCode,
        showCourse ? paper.courseName : null,
        paper.sitting,
        paper.kind === "cat" ? "CAT" : null,
        current ? "current paper" : null,
      ]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed }) => [
        styles.row,
        !inset && { marginHorizontal: 0 },
        inset && first && styles.first,
        inset && last && styles.last,
        (pressed || current) && { backgroundColor: current ? colors.tintSoft : colors.cellPressed },
      ]}
    >
      <View style={styles.icon}>
        <Feather name="file-text" size={18} color={colors.tint} />
      </View>
      <View style={[styles.body, !last && styles.separator]}>
        <View style={{ flex: 1 }}>
          {showCourse && paper.courseCode ? <Text style={styles.code}>{paper.courseCode}</Text> : null}
          <Text style={type.body} numberOfLines={2}>
            {title}
          </Text>
          {!showCourse ? <Text style={type.footnote}>{paper.kind === "cat" ? "CAT" : "Exam"}</Text> : null}
        </View>
        <View style={styles.trailing}>
          {showCourse && paper.kind === "cat" ? <Text style={styles.cat}>CAT</Text> : null}
          {showCourse && paper.sitting ? <Text style={type.subheadline}>{paper.sitting}</Text> : null}
          {saved ? <Ionicons name="bookmark" size={15} color={colors.tint} accessibilityLabel="Saved" /> : null}
          {busy ? (
            <ActivityIndicator size="small" color={colors.tint} />
          ) : (
            <Feather name="chevron-right" size={18} color={colors.tertiaryLabel} />
          )}
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  row: {
    marginHorizontal: grouped.inset,
    backgroundColor: colors.cell,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    minHeight: grouped.rowMinHeight,
  },
  first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
  last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.tintSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    paddingVertical: 11,
    paddingRight: 12,
    gap: 8,
  },
  // Inset separator starts at the text, like iOS lists.
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  code: { fontSize: 13, lineHeight: 17, fontWeight: "600", color: colors.tint },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  cat: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
    backgroundColor: colors.catBadge,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: "hidden",
  },
});
