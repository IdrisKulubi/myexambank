import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import type { Colors, TextStyles } from "../theme/ios";
import { useThemedStyles } from "../theme/ThemeProvider";

/**
 * iOS-style segmented control. The selected thumb glides to the new segment on a
 * critically damped spring (no overshoot) and highlights on touch-down.
 */
export default function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
  accessibilityLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width ? (width - 4) / options.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    const target = index * segment;
    x.value = reducedMotion || !segment ? target : withSpring(target, { dampingRatio: 1, duration: 300 });
  }, [index, segment, reducedMotion, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      style={[styles.track, disabled && { opacity: 0.5 }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {segment ? <Animated.View style={[styles.thumb, { width: segment }, thumb]} /> : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            style={({ pressed }) => [styles.segment, pressed && !selected && { opacity: 0.5 }]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Colors, _type: TextStyles) =>
  StyleSheet.create({
    track: {
      flexDirection: "row",
      backgroundColor: colors.fill,
      borderRadius: 9,
      padding: 2,
      minHeight: 32,
    },
    thumb: {
      position: "absolute",
      top: 2,
      bottom: 2,
      left: 2,
      borderRadius: 7,
      backgroundColor: colors.cell,
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    segment: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 6 },
    label: { fontSize: 13, fontWeight: "500", color: colors.label },
    labelSelected: { fontWeight: "600" },
  });
