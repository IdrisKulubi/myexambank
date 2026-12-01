import React, { useEffect, useRef } from "react";
import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";

/**
 * Header bookmark. Dips on touch-down (instant feedback), and when it becomes
 * saved the filled icon pops in so the change is unmistakable. Unsaving just
 * settles back: removing shouldn't celebrate.
 */
export default function BookmarkButton({ saved, onPress }: { saved: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const prev = useRef(saved);

  useEffect(() => {
    if (saved && !prev.current && !reducedMotion) {
      scale.value = withSequence(
        withTiming(1.3, { duration: 120 }),
        withSpring(1, { dampingRatio: 0.7, duration: 350 }),
      );
    }
    prev.current = saved;
  }, [saved, reducedMotion, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (!reducedMotion) scale.value = withTiming(0.85, { duration: 90 });
      }}
      onPressOut={() => {
        if (!reducedMotion) scale.value = withSpring(1, { dampingRatio: 1, duration: 250 });
      }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={saved ? "Remove from Saved" : "Save paper"}
      accessibilityState={{ selected: saved }}
    >
      <Animated.View style={style}>
        <Ionicons name={saved ? "bookmark" : "bookmark-outline"} size={22} color={colors.tint} />
      </Animated.View>
    </Pressable>
  );
}
