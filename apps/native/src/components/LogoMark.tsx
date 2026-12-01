import type { ComponentProps } from "react";
import { View, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

type AnimatedViewStyle = ComponentProps<typeof Animated.View>["style"];

interface Props {
  size: number;
  /** Page colour (ink). */
  page: string;
  /** Lens colour (accent). */
  lens: string;
  /** Colour of whatever sits behind the mark: used to paint the gaps cut around the lens and the text lines. */
  background: string;
  /** Animated transform for the lens group (e.g. a search sweep). Translations are in px. */
  lensStyle?: AnimatedViewStyle;
  /** Animated style for the page. Must include its own `rotate` (the resting tilt is -8deg). */
  pageStyle?: AnimatedViewStyle;
}

/**
 * The MyExamHub mark (design/logo, direction B3 "Pulled") drawn with plain Views,
 * so it can animate without react-native-svg. Same 100-unit grid as the SVG:
 * a page tilted -8deg about its centre, a level lens at (62, 62) with a handle at 45deg.
 * The SVG cuts gaps with a mask; here they are painted in `background`.
 */
export default function LogoMark({ size, page, lens, background, lensStyle, pageStyle }: Props) {
  const u = size / 100;
  // Optical-centre nudge, matching the SVG master's translate(0.9 1.3).
  const box = (x: number, y: number, w: number, h: number): ViewStyle => ({
    position: "absolute",
    left: (x + 0.9) * u,
    top: (y + 1.3) * u,
    width: w * u,
    height: h * u,
  });
  const local = (x: number, y: number, w: number, h: number): ViewStyle => ({
    position: "absolute",
    left: x * u,
    top: y * u,
    width: w * u,
    height: h * u,
  });

  // Handle runs from (71.5, 71.5) to (81, 81): centre (76.25, 76.25), length 13.43.
  const H = 76.25;
  const L = 13.435;

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Animated.View
        style={[
          box(18, 16, 48, 64),
          { borderRadius: 10 * u, backgroundColor: page, transform: [{ rotate: "-8deg" }] },
          pageStyle,
        ]}
      >
        <View style={[local(10, 13, 26, 6), { borderRadius: 3 * u, backgroundColor: background }]} />
        <View style={[local(10, 25, 16, 6), { borderRadius: 3 * u, backgroundColor: background }]} />
      </Animated.View>

      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: size, height: size }, lensStyle]}>
        {/* Gaps around the lens and handle */}
        <View style={[box(42.5, 42.5, 39, 39), { borderRadius: 19.5 * u, backgroundColor: background }]} />
        <View
          style={[
            box(H - (L + 16.5) / 2, H - 8.25, L + 16.5, 16.5),
            { borderRadius: 8.25 * u, backgroundColor: background, transform: [{ rotate: "45deg" }] },
          ]}
        />
        {/* Lens ring and handle */}
        <View
          style={[box(47.25, 47.25, 29.5, 29.5), { borderRadius: 14.75 * u, borderWidth: 5.5 * u, borderColor: lens }]}
        />
        <View
          style={[
            box(H - (L + 7) / 2, H - 3.5, L + 7, 7),
            { borderRadius: 3.5 * u, backgroundColor: lens, transform: [{ rotate: "45deg" }] },
          ]}
        />
      </Animated.View>
    </View>
  );
}
