import { useEffect } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Animated from "react-native-reanimated";
import { useTheme } from "../theme/ThemeProvider";
import LogoMark from "./LogoMark";

interface Props {
  size?: number;
  /** Colour behind the loader. Defaults to the grouped background. */
  background?: string;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

const ease = Easing.bezier(0.45, 0, 0.55, 1);

/**
 * Loading indicator built from the logo: the lens sweeps across the page, searching.
 * Same path and timing as the web LogoLoader (1.8 s loop). Pulses instead under Reduce Motion.
 */
export default function LogoLoader({ size = 48, background, label = "Loading", style }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = withRepeat(withTiming(0.45, { duration: 800, easing: ease }), -1, true);
    } else {
      // Fractions of the grid → px. Path: rest → over the text lines → part way back → rest.
      const u = size / 100;
      const sweep = (a: number, b: number) =>
        withRepeat(
          withSequence(
            withDelay(216, withTiming(a * u, { duration: 540, easing: ease })),
            withTiming(b * u, { duration: 504, easing: ease }),
            withTiming(0, { duration: 540, easing: ease }),
          ),
          -1,
        );
      x.value = sweep(-20, -4);
      y.value = sweep(-24, -14);
    }
    return () => {
      cancelAnimation(x);
      cancelAnimation(y);
      cancelAnimation(opacity);
    };
  }, [reducedMotion, size, x, y, opacity]);

  const lensStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[{ alignItems: "center", justifyContent: "center" }, style]}
    >
      <Animated.View style={fade}>
        <LogoMark
          size={size}
          page={colors.label}
          lens={colors.tint}
          background={background ?? colors.groupedBackground}
          lensStyle={lensStyle}
        />
      </Animated.View>
    </View>
  );
}
