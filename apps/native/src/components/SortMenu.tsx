import React, { useCallback, useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import type { PaperSort } from "../lib/api";
import { BEST_MATCH, SORT_OPTIONS } from "../lib/paper-sort";
import { useTheme } from "../theme/ThemeProvider";
import { OverlayHost } from "./PaperPeek";
import type { AnchorRect } from "./AddMenu";

/*
 * Sort ⌄ for Papers: an iOS-style pull-down, same language as the "+" menu
 * (AddMenu.tsx) and the paper peek:
 *  - Grows out of the Sort pill and shrinks back into it (spatial consistency).
 *  - Critically damped spring, interruptible; reduced motion = fades only.
 *  - A light scrim dims the list; tap anywhere to close.
 *  - Checkmark on the leading edge, like iOS sort menus, with a line saying
 *    what each order does. Picking closes at once.
 */

const SPRING = { dampingRatio: 1, duration: 340 } as const;
const OUT_MS = 200;
const MARGIN = 16;
const GAP = 8;
const MENU_W = 300;

type Choice = { value: PaperSort | undefined; title: string; subtitle: string; icon: IconName };
type IconName = React.ComponentProps<typeof Ionicons>["name"];

const ICON: Record<PaperSort, IconName> = {
  newest: "calendar-outline",
  oldest: "time-outline",
  added: "cloud-upload-outline",
  az: "text-outline",
};

export default function SortMenu({
  anchor,
  sort,
  searching,
  onPick,
  onClose,
}: {
  /** The Sort pill's on-screen rect; the menu shows while this is set. */
  anchor: AnchorRect | null;
  sort: PaperSort | undefined;
  /** A query is typed, so "Best match" is on offer (and the default). */
  searching: boolean;
  onPick: (sort: PaperSort | undefined) => void;
  onClose: () => void;
}) {
  if (!anchor) return null;
  return (
    <MenuOverlay
      key={`${anchor.x},${anchor.y}`}
      anchor={anchor}
      sort={sort}
      searching={searching}
      onPick={onPick}
      onClose={onClose}
    />
  );
}

function MenuOverlay({
  anchor,
  sort,
  searching,
  onPick,
  onClose,
}: {
  anchor: AnchorRect;
  sort: PaperSort | undefined;
  searching: boolean;
  onPick: (sort: PaperSort | undefined) => void;
  onClose: () => void;
}) {
  const { colors, type, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const { width: screenW } = useWindowDimensions();
  const closing = useRef(false);
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = reducedMotion ? withTiming(1, { duration: 160 }) : withSpring(1, SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dismiss = useCallback(
    (after?: () => void) => {
      if (closing.current) return;
      closing.current = true;
      // Apply the choice straight away so the list starts loading while the menu folds away.
      after?.();
      p.value = withTiming(0, { duration: OUT_MS });
      setTimeout(onClose, OUT_MS);
    },
    [onClose, p],
  );

  const choices: Choice[] = [
    ...(searching ? [{ value: undefined, ...BEST_MATCH, icon: "sparkles-outline" as IconName }] : []),
    ...SORT_OPTIONS.map((o) => ({ value: o.value, title: o.title, subtitle: o.subtitle, icon: ICON[o.value] })),
  ];
  const isOn = (c: Choice) => c.value === sort || (!sort && !searching && c.value === "newest");
  // Newest is already the order when nothing is typed, so picking it just clears the choice.
  const valueFor = (c: Choice) => (c.value === "newest" && !searching ? undefined : c.value);

  // Hang under the pill, right edges aligned, kept on screen.
  const width = Math.min(MENU_W, screenW - MARGIN * 2);
  const left = Math.max(MARGIN, Math.min(anchor.x + anchor.width - width, screenW - MARGIN - width));
  const top = anchor.y + anchor.height + GAP;
  const originX = Math.max(0, Math.min(width, anchor.x + anchor.width / 2 - left));
  const menuBg = isDark ? "#2C2C2E" : colors.cell;

  const scrimStyle = useAnimatedStyle(() => ({ opacity: p.value }));
  const menuStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.4, 1], [0, 1, 1]),
    transform: reducedMotion
      ? []
      : [{ translateY: interpolate(p.value, [0, 1], [-6, 0]) }, { scale: interpolate(p.value, [0, 1], [0.35, 1]) }],
  }));

  return (
    <OverlayHost onRequestClose={() => dismiss()}>
      <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.14)" }]}
          onPress={() => dismiss()}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        />
      </Animated.View>

      <Animated.View
        accessibilityViewIsModal
        style={[styles.menu, { top, left, width, transformOrigin: `${originX}px 0px` }, menuStyle]}
      >
        <View style={[styles.clip, { backgroundColor: menuBg }]}>
          <Text style={[type.footnote, styles.header]} accessibilityRole="header">
            Sort by
          </Text>
          {choices.map((c, i) => (
            <SortRow
              key={c.value ?? "best"}
              choice={c}
              on={isOn(c)}
              index={i}
              progress={p}
              reducedMotion={reducedMotion}
              onPress={() => dismiss(() => onPick(valueFor(c)))}
            />
          ))}
        </View>
      </Animated.View>
    </OverlayHost>
  );
}

function SortRow({
  choice,
  on,
  index,
  progress,
  reducedMotion,
  onPress,
}: {
  choice: Choice;
  on: boolean;
  index: number;
  progress: SharedValue<number>;
  reducedMotion: boolean;
  onPress: () => void;
}) {
  const { colors, type } = useTheme();
  // Rows settle a beat after the panel, top to bottom.
  const row = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    if (!reducedMotion) row.value = withDelay(40 + index * 30, withSpring(1, SPRING));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rowStyle = useAnimatedStyle(() => ({
    opacity: Math.min(row.value, progress.value),
    transform: [{ translateY: interpolate(row.value, [0, 1], [5, 0]) }],
  }));

  return (
    <Animated.View style={rowStyle}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={choice.title}
        accessibilityHint={choice.subtitle}
        style={({ pressed }) => [
          styles.row,
          { borderTopColor: colors.separator },
          pressed && { backgroundColor: colors.cellPressed },
        ]}
      >
        <View style={styles.check}>
          {on ? <Ionicons name="checkmark" size={19} color={colors.tint} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.body, on && { fontWeight: "600" }]} numberOfLines={1}>
            {choice.title}
          </Text>
          <Text style={[type.footnote, { marginTop: 1 }]} numberOfLines={2}>
            {choice.subtitle}
          </Text>
        </View>
        <Ionicons name={choice.icon} size={20} color={on ? colors.tint : colors.secondaryLabel} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    borderRadius: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 28,
    elevation: 14,
  },
  clip: { borderRadius: 14, overflow: "hidden", paddingBottom: 2 },
  header: { paddingHorizontal: 16, paddingTop: 11, paddingBottom: 7 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  check: { width: 26, alignItems: "center" },
});
