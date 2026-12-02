import React, { useRef } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useIsSaved } from "../lib/saved";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";
import type { Paper } from "../lib/types";
import { HOLD_MS, usePaperPeek } from "./PaperPeek";

type ContentProps = {
  paper: Paper;
  showCourse: boolean;
  separator: boolean;
  busy?: boolean;
  /** Hide the chevron (the lifted preview has nowhere to go). */
  chevron?: boolean;
  /** Opened before on this phone. */
  viewed?: boolean;
};

/** Icon + text + trailing accessories, shared by the list row and the lifted preview. */
export function PaperRowContent({ paper, showCourse, separator, busy, chevron = true, viewed = false }: ContentProps) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const saved = useIsSaved(paper.id);
  const title = showCourse ? paper.courseName : (paper.sitting ?? paper.fileName);
  return (
    <>
      <View style={styles.icon}>
        <Feather name="file-text" size={18} color={colors.tint} />
      </View>
      <View style={[styles.body, separator && styles.separator]}>
        <View style={{ flex: 1 }}>
          {showCourse && paper.courseCode ? <Text style={styles.code}>{paper.courseCode}</Text> : null}
          <Text style={type.body} numberOfLines={2}>
            {title}
          </Text>
          {!showCourse ? (
            <Text style={type.footnote}>
              {paper.kind === "cat" ? "CAT" : "Exam"}
              {viewed ? <Text style={{ color: colors.success }}>{"  ✓ Opened"}</Text> : null}
            </Text>
          ) : null}
        </View>
        <View style={styles.trailing}>
          {showCourse && paper.kind === "cat" ? <Text style={styles.cat}>CAT</Text> : null}
          {showCourse && paper.sitting ? <Text style={type.subheadline}>{paper.sitting}</Text> : null}
          {saved ? <Ionicons name="bookmark" size={15} color={colors.tint} accessibilityLabel="Saved" /> : null}
          {busy ? (
            <ActivityIndicator size="small" color={colors.tint} />
          ) : chevron ? (
            <Feather name="chevron-right" size={18} color={colors.tertiaryLabel} />
          ) : null}
        </View>
      </View>
    </>
  );
}

/**
 * One row of an inset-grouped list.
 *  - The highlight appears the instant a finger touches down (skill §1).
 *  - With `onOpenFromMenu`, touch-and-hold lifts the row into a context menu:
 *    while the finger rests, the row slowly sinks (it hints that something is
 *    coming, skill §8); at the hold threshold it lifts out from exactly where
 *    it sits (PaperPeek). Releasing early springs it back.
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
  viewed = false,
  onOpenFromMenu,
}: {
  paper: Paper;
  first: boolean;
  last: boolean;
  onPress: () => void;
  showCourse?: boolean;
  current?: boolean;
  busy?: boolean;
  /** false when the row sits inside a container that already insets and rounds it. */
  inset?: boolean;
  /** Opened before on this phone (shown on course sittings). */
  viewed?: boolean;
  /** Enables touch-and-hold → context menu; called by its "Open" action. */
  onOpenFromMenu?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const peek = usePaperPeek();
  const reducedMotion = useReducedMotion();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const scale = useSharedValue(1);
  const lifted = peek.liftedId === paper.id;

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  function openMenu() {
    if (!onOpenFromMenu) return;
    ref.current?.measureInWindow((x, y, width, height) => {
      peek.open({
        paper,
        rect: { x, y, width, height },
        showCourse,
        startScale: scale.value,
        onOpen: onOpenFromMenu,
      });
      scale.value = 1; // the preview takes over; the row stays hidden until it lands back
    });
  }

  const radius = {
    borderTopLeftRadius: inset && first ? grouped.radius : 0,
    borderTopRightRadius: inset && first ? grouped.radius : 0,
    borderBottomLeftRadius: inset && last ? grouped.radius : 0,
    borderBottomRightRadius: inset && last ? grouped.radius : 0,
  };

  return (
    <Animated.View
      ref={ref}
      collapsable={false}
      style={[inset ? styles.inset : null, animated, { opacity: lifted ? 0 : 1 }]}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          if (!onOpenFromMenu || reducedMotion) return;
          // Sink gently for the whole hold, so the lift reads as its continuation.
          scale.value = withTiming(0.965, { duration: HOLD_MS });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { dampingRatio: 1, duration: 250 });
        }}
        onLongPress={onOpenFromMenu ? openMenu : undefined}
        delayLongPress={HOLD_MS}
        accessibilityActions={onOpenFromMenu ? [{ name: "longpress", label: "Show actions" }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "longpress") openMenu();
        }}
        accessibilityRole="button"
        accessibilityHint={onOpenFromMenu ? "Touch and hold for Save, Open and Download" : undefined}
        accessibilityLabel={[
          paper.courseCode,
          showCourse ? paper.courseName : null,
          paper.sitting,
          paper.kind === "cat" ? "CAT" : null,
          current ? "current paper" : null,
          viewed ? "opened" : null,
        ]
          .filter(Boolean)
          .join(", ")}
        style={({ pressed }) => [
          styles.row,
          radius,
          (pressed || current) && { backgroundColor: current ? colors.tintSoft : colors.cellPressed },
        ]}
      >
        <PaperRowContent paper={paper} showCourse={showCourse} separator={!last} busy={busy} viewed={viewed} />
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = (colors: Colors, _type: TextStyles) =>
  StyleSheet.create({
    inset: { marginHorizontal: grouped.inset },
    row: {
      backgroundColor: colors.cell,
      flexDirection: "row",
      alignItems: "center",
      paddingLeft: 16,
      minHeight: grouped.rowMinHeight,
    },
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
