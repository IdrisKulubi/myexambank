import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import LogoMark from "./LogoMark";

// Must match app.json → expo-splash-screen (backgroundColor, imageWidth) and design/logo/myexamhub-splash.svg,
// so the hand-off from the native splash is seamless.
const BLUE = "#0D87E1";
const LENS_ON_BLUE = "#92C9F1";
const SIZE = 200;

const ease = Easing.bezier(0.45, 0, 0.55, 1);
const INTRO_MS = 1000;
const EXIT_MS = 380;

interface Props {
  /** True once fonts, cache and theme are loaded and the app underneath can show. */
  ready: boolean;
  onDone: () => void;
}

/**
 * Launch animation. Takes over from the static native splash (same logo, same spot),
 * plays one search sweep while the app loads, then zooms slightly and fades to reveal the app.
 */
export default function AppIntro({ ready, onDone }: Props) {
  const reducedMotion = useReducedMotion();
  const [played, setPlayed] = useState(false);
  const exiting = useRef(false);

  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const tilt = useSharedValue(-8);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  // 1. Native splash → this view, then one sweep: lens searches the page as the page is pulled back.
  const started = useRef(false);
  function start() {
    if (started.current) return; // onLayout fires again on rotation
    started.current = true;
    SplashScreen.hide();
    if (reducedMotion) {
      setPlayed(true);
      return;
    }
    const u = SIZE / 100;
    const half = INTRO_MS / 2;
    x.value = withSequence(withTiming(-20 * u, { duration: half, easing: ease }), withTiming(0, { duration: half, easing: ease }));
    y.value = withSequence(withTiming(-24 * u, { duration: half, easing: ease }), withTiming(0, { duration: half, easing: ease }));
    tilt.value = withSequence(withTiming(-13, { duration: half, easing: ease }), withTiming(-8, { duration: half, easing: ease }));
    setTimeout(() => setPlayed(true), INTRO_MS);
  }

  // 2. Once the sweep has played and the app is ready, reveal it.
  useEffect(() => {
    if (!ready || !played || exiting.current) return;
    exiting.current = true;
    const out = { duration: EXIT_MS, easing: Easing.out(Easing.cubic) };
    if (!reducedMotion) scale.value = withTiming(1.12, out);
    opacity.value = withTiming(0, out);
    const t = setTimeout(onDone, EXIT_MS);
    return () => clearTimeout(t);
  }, [ready, played, reducedMotion, onDone, scale, opacity]);

  const lensStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  const pageStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.overlay, fade]}
      onLayout={start}
      pointerEvents={played && ready ? "none" : "auto"}
      accessible
      accessibilityLabel="MyExamHub is loading"
    >
      <Animated.View style={markStyle}>
        <LogoMark size={SIZE} page="#FFFFFF" lens={LENS_ON_BLUE} background={BLUE} lensStyle={lensStyle} pageStyle={pageStyle} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: BLUE, alignItems: "center", justifyContent: "center", zIndex: 100 },
});
