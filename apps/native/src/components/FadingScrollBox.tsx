import React, { useMemo } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * A rounded card whose content scrolls inside it, like a picker wheel: rows
 * look like they slide away under the rim. Each edge has two eased layers:
 *  - a dissolve into the card's own surface (reads like a soft blur), and
 *  - a gentle dark shade on top of it.
 * Both follow a cosine curve, so there is no visible line where the shade
 * starts or ends (a straight two-stop gradient leaves a hard band). Each edge
 * only shows when there is more content that way, and grows with the scroll.
 */

const FADE = 56; // px of shading at each edge
const STEPS = 12;

/** "#RRGGBB" or "rgba(r,g,b,a)" -> [r, g, b, a]. */
function parseColor(c: string): [number, number, number, number] {
  if (c.startsWith("#")) {
    const h = c.slice(1);
    const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 1];
  return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1];
}

/** Colours + locations for a cosine-eased fade from `color` at `peak` alpha to clear. */
function easedStops(color: string, peak: number, reverse: boolean) {
  const [r, g, b, a] = parseColor(color);
  const colors: string[] = [];
  const locations: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const alpha = a * peak * 0.5 * (1 + Math.cos(Math.PI * t));
    colors.push(`rgba(${r},${g},${b},${alpha.toFixed(3)})`);
    locations.push(t);
  }
  if (reverse) {
    colors.reverse();
    locations.reverse();
    return { colors, locations: locations.map((l) => 1 - l) };
  }
  return { colors, locations };
}

export default function FadingScrollBox({
  maxHeight,
  style,
  fade = FADE,
  surface,
  contentContainerStyle,
  children,
}: {
  maxHeight: number;
  style?: StyleProp<ViewStyle>;
  /** Height of each edge shade in px. */
  fade?: number;
  /** Colour the rows dissolve into at the edges; defaults to the card colour. */
  surface?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const edge = useMemo(() => {
    const base = surface ?? colors.cell;
    return {
      dissolveTop: easedStops(base, 0.92, false),
      dissolveBottom: easedStops(base, 0.92, true),
      shadeTop: easedStops(colors.edgeShade, 1, false),
      shadeBottom: easedStops(colors.edgeShade, 1, true),
    };
  }, [surface, colors.cell, colors.edgeShade]);
  const styles = useThemedStyles(makeStyles);
  const offset = useSharedValue(0);
  const contentH = useSharedValue(0);
  const boxH = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    offset.value = e.contentOffset.y;
    contentH.value = e.contentSize.height;
    boxH.value = e.layoutMeasurement.height;
  });

  // Opacity ramps over the first/last FADE px, so the shade grows as you scroll in.
  const topStyle = useAnimatedStyle(() => ({
    opacity: withTiming(Math.min(1, Math.max(0, offset.value / fade)), { duration: 80 }),
  }));
  const bottomStyle = useAnimatedStyle(() => {
    const remaining = contentH.value - boxH.value - offset.value;
    return {
      opacity: withTiming(Math.min(1, Math.max(0, remaining / fade)), { duration: 80 }),
    };
  });

  return (
    <View style={[styles.box, { maxHeight }, style]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={contentContainerStyle}
        onLayout={(e) => {
          boxH.value = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_, h) => {
          contentH.value = h;
        }}
      >
        {children}
      </Animated.ScrollView>
      <Animated.View pointerEvents="none" style={[styles.edge, styles.top, { height: fade }, topStyle]}>
        <LinearGradient colors={edge.dissolveTop.colors as [string, string, ...string[]]} locations={edge.dissolveTop.locations as [number, number, ...number[]]} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={edge.shadeTop.colors as [string, string, ...string[]]} locations={edge.shadeTop.locations as [number, number, ...number[]]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.edge, styles.bottom, { height: fade }, bottomStyle]}>
        <LinearGradient colors={edge.dissolveBottom.colors as [string, string, ...string[]]} locations={edge.dissolveBottom.locations as [number, number, ...number[]]} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={edge.shadeBottom.colors as [string, string, ...string[]]} locations={edge.shadeBottom.locations as [number, number, ...number[]]} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  box: {
    marginHorizontal: grouped.inset,
    borderRadius: grouped.radius,
    backgroundColor: colors.cell,
    overflow: "hidden",
  },
  edge: { position: "absolute", left: 0, right: 0, height: FADE },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
