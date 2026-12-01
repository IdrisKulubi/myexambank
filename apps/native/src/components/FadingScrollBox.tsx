import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { colors, grouped } from "../theme/ios";

/*
 * A rounded card whose content scrolls inside it, like a picker wheel: the top
 * and bottom edges shade slightly darker so rows look like they slide away
 * under the rim. Each shade only shows when there is more content that way,
 * and fades in/out with the scroll position (no shade at the very top/bottom).
 */

const FADE = 36; // px of shading at each edge
const SHADE = "rgba(60,60,67,0.10)"; // systemGray-ish, just a touch darker than the card
const CLEAR = "rgba(255,255,255,0)";

export default function FadingScrollBox({
  maxHeight,
  style,
  children,
}: {
  maxHeight: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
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
    opacity: withTiming(Math.min(1, Math.max(0, offset.value / FADE)), { duration: 80 }),
  }));
  const bottomStyle = useAnimatedStyle(() => {
    const remaining = contentH.value - boxH.value - offset.value;
    return {
      opacity: withTiming(Math.min(1, Math.max(0, remaining / FADE)), { duration: 80 }),
    };
  });

  return (
    <View style={[styles.box, { maxHeight }, style]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        onLayout={(e) => {
          boxH.value = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_, h) => {
          contentH.value = h;
        }}
      >
        {children}
      </Animated.ScrollView>
      <Animated.View pointerEvents="none" style={[styles.edge, styles.top, topStyle]}>
        <LinearGradient colors={[SHADE, CLEAR]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.edge, styles.bottom, bottomStyle]}>
        <LinearGradient colors={[CLEAR, SHADE]} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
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
