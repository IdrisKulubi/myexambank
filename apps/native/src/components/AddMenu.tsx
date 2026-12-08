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
import { useTheme } from "../theme/ThemeProvider";
import { OverlayHost } from "./PaperPeek";

/*
 * The Papers "+" menu: upload a paper, request a feature or raise a concern.
 * Same visual language as the paper peek menu (PaperPeek.tsx), modelled on iOS
 * pull-down menus:
 *
 *  - Spatial consistency: the menu grows out of the "+" button's corner and
 *    shrinks back into it; the "+" turns into an "×" in place while it's open.
 *  - Critically damped springs (no bounce), interruptible: every value animates
 *    from where it currently is.
 *  - Dim to focus: a scrim pushes the screen back; tap anywhere to close.
 *  - Each choice gets a Settings-style colour tile and a one-line explanation,
 *    so students know what happens before they tap.
 *  - Reduced motion: fades only.
 */

export type AddAction = "upload" | "request" | "report";
export type AnchorRect = { x: number; y: number; width: number; height: number };

const SPRING = { dampingRatio: 1, duration: 380 } as const;
const OUT_MS = 240;
const MENU_MAX_W = 420; // phones: edge to edge with equal margins; tablets: centred
const MARGIN = 16;
const GAP = 10;

const ITEMS: {
  action: AddAction;
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  color: string;
}[] = [
  {
    action: "upload",
    title: "Upload a Paper",
    subtitle: "PDF, Word file or photos",
    icon: "arrow-up",
    color: "#0D87E1",
  },
  {
    action: "request",
    title: "Request a Feature",
    subtitle: "Tell us what to add next",
    icon: "bulb",
    color: "#FF9500",
  },
  {
    action: "report",
    title: "Raise a Concern",
    subtitle: "Wrong paper, bug or anything else",
    icon: "flag",
    color: "#FF3B30",
  },
];

export default function AddMenu({
  anchor,
  onClose,
  onPick,
}: {
  /** The "+" button's on-screen rect; the menu is shown while this is set. */
  anchor: AnchorRect | null;
  onClose: () => void;
  onPick: (action: AddAction) => void;
}) {
  if (!anchor) return null;
  return <MenuOverlay key={`${anchor.x},${anchor.y}`} anchor={anchor} onClose={onClose} onPick={onPick} />;
}

function MenuOverlay({
  anchor,
  onClose,
  onPick,
}: {
  anchor: AnchorRect;
  onClose: () => void;
  onPick: (action: AddAction) => void;
}) {
  const { colors, type, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const { width: screenW } = useWindowDimensions();
  const closing = useRef(false);
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = reducedMotion ? withTiming(1, { duration: 180 }) : withSpring(1, SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Reverse into the button, then unmount; `after` runs once the overlay is gone. */
  const dismiss = useCallback(
    (after?: () => void) => {
      if (closing.current) return;
      closing.current = true;
      p.value = withTiming(0, { duration: OUT_MS });
      setTimeout(() => {
        onClose();
        // A sheet can only be presented once this overlay has left the screen.
        after?.();
      }, OUT_MS);
    },
    [onClose, p],
  );

  const width = Math.min(MENU_MAX_W, screenW - MARGIN * 2);
  const left = (screenW - width) / 2;
  // Grow out of the "+" button even though the panel is centred.
  const originX = Math.max(0, anchor.x + anchor.width / 2 - left);
  const top = anchor.y + anchor.height + GAP;
  const menuBg = isDark ? "#2C2C2E" : colors.cell;

  const scrimStyle = useAnimatedStyle(() => ({ opacity: p.value }));
  const menuStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.4, 1], [0, 1, 1]),
    transform: reducedMotion
      ? []
      : [
          { translateY: interpolate(p.value, [0, 1], [-8, 0]) },
          { scale: interpolate(p.value, [0, 1], [0.3, 1]) },
        ],
  }));
  const plusStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(p.value, [0, 1], [0, 45])}deg` }],
  }));
  const plusBgStyle = useAnimatedStyle(() => ({ opacity: p.value }));

  return (
    <OverlayHost onRequestClose={() => dismiss()}>
      <Animated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.22)" }]}
          onPress={() => dismiss()}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        />
      </Animated.View>

      {/* The "+" stays in place above the scrim and turns into an "×". */}
      <Pressable
        onPress={() => dismiss()}
        accessibilityRole="button"
        accessibilityLabel="Close menu"
        hitSlop={10}
        style={{
          position: "absolute",
          left: anchor.x + anchor.width / 2 - 18,
          top: anchor.y + anchor.height / 2 - 18,
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { borderRadius: 18, backgroundColor: menuBg }, plusBgStyle]}
        />
        <Animated.View style={plusStyle}>
          <Ionicons name="add" size={28} color={colors.tint} />
        </Animated.View>
      </Pressable>

      <Animated.View
        accessibilityViewIsModal
        style={[styles.menu, { top, left, width, transformOrigin: `${originX}px 0px` }, menuStyle]}
      >
        <View style={[styles.clip, { backgroundColor: menuBg }]}>
          <Text style={[type.footnote, styles.header]} accessibilityRole="header">
            What would you like to do?
          </Text>
          {ITEMS.map((it, i) => (
            <MenuRow
              key={it.action}
              item={it}
              index={i}
              progress={p}
              reducedMotion={reducedMotion}
              onPress={() => dismiss(() => onPick(it.action))}
            />
          ))}
        </View>
      </Animated.View>
    </OverlayHost>
  );
}

function MenuRow({
  item,
  index,
  progress,
  reducedMotion,
  onPress,
}: {
  item: (typeof ITEMS)[number];
  index: number;
  progress: SharedValue<number>;
  reducedMotion: boolean;
  onPress: () => void;
}) {
  const { colors, type } = useTheme();
  // Rows settle a beat after the panel, top to bottom.
  const row = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    if (!reducedMotion) row.value = withDelay(60 + index * 40, withSpring(1, SPRING));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rowStyle = useAnimatedStyle(() => ({
    opacity: Math.min(row.value, progress.value),
    transform: [{ translateY: interpolate(row.value, [0, 1], [6, 0]) }],
  }));

  return (
    <Animated.View style={rowStyle}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={item.title}
        accessibilityHint={item.subtitle}
        style={({ pressed }) => [
          styles.row,
          { borderTopColor: colors.separator },
          pressed && { backgroundColor: colors.cellPressed },
        ]}
      >
        {({ pressed }) => (
          <>
            <View
              style={[
                styles.tile,
                { backgroundColor: item.color, transform: [{ scale: pressed ? 0.92 : 1 }] },
              ]}
            >
              <Ionicons name={item.icon} size={19} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.body} numberOfLines={1}>
                {item.title}
              </Text>
              {/* Wraps rather than truncates when the phone uses a larger text size. */}
              <Text style={[type.footnote, { marginTop: 1 }]} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.tertiaryLabel} />
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    borderRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 28,
    elevation: 14,
  },
  clip: { borderRadius: 16, overflow: "hidden", paddingBottom: 4 },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tile: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
});
