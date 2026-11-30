import React, { useEffect, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { DEMO_COURSES } from "../lib/demo-papers";

/*
 * Sign-in hero: the app demonstrating itself. A search field types a real
 * course code, that course's latest sittings appear, then it clears and moves
 * on to the next course. "Show, don't tell."
 *  - Reduce Motion: shows one course statically — no typing, no movement.
 *  - Pauses while the app is in the background.
 *  - Screen readers get one sentence describing it instead of the animation.
 */

const BRAND = "#0D87E1";
const INK = "#1D1D1F";
const SECONDARY = "#6E6E73";

const TYPE_MS = 95; // per character typed
const DELETE_MS = 35; // per character erased
const HOLD_MS = 2800; // results visible before moving on

function Caret() {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reducedMotion) return;
    opacity.value = withRepeat(
      withSequence(withTiming(0, { duration: 450 }), withTiming(1, { duration: 450 })),
      -1,
    );
  }, [reducedMotion, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.caret, style]} />;
}

export default function LiveSearchDemo() {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(reducedMotion ? DEMO_COURSES[0].code : "");
  const [showResults, setShowResults] = useState(reducedMotion);
  const [active, setActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);

  // One full cycle per course: type → show → clear → next.
  useEffect(() => {
    if (reducedMotion) {
      setTyped(DEMO_COURSES[0].code);
      setShowResults(true);
      return;
    }
    if (!active) return;

    const code = DEMO_COURSES[index].code;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

    setTyped("");
    setShowResults(false);
    let t = 350;
    for (let i = 1; i <= code.length; i++) at((t += TYPE_MS), () => setTyped(code.slice(0, i)));
    at((t += 180), () => setShowResults(true));
    at((t += HOLD_MS), () => setShowResults(false));
    t += 200;
    for (let i = code.length - 1; i >= 0; i--) at((t += DELETE_MS), () => setTyped(code.slice(0, i)));
    at(t + 250, () => setIndex((n) => (n + 1) % DEMO_COURSES.length));

    return () => timers.forEach(clearTimeout);
  }, [index, active, reducedMotion]);

  const course = DEMO_COURSES[index];

  return (
    <View
      accessible
      accessibilityLabel="Example: searching a course code shows every past sitting of that course."
    >
      <View style={styles.field} importantForAccessibility="no-hide-descendants">
        <Feather name="search" size={17} color="#8E8E93" />
        <Text style={[styles.fieldText, !typed && styles.placeholder]} numberOfLines={1}>
          {typed || "Course code or name"}
        </Text>
        {typed ? <Caret /> : null}
      </View>

      <View style={styles.results} importantForAccessibility="no-hide-descendants">
        {showResults ? (
          <>
            {course.sittings.map((sitting, i) => (
              <Animated.View
                key={`${course.code}-${sitting}`}
                entering={reducedMotion ? undefined : FadeInDown.duration(320).delay(i * 80)}
                exiting={reducedMotion ? undefined : FadeOut.duration(140)}
                style={styles.row}
              >
                <View style={styles.rowIcon}>
                  <Feather name="file-text" size={16} color={BRAND} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowCode}>{course.code}</Text>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {course.name}
                  </Text>
                </View>
                <Text style={styles.rowSitting}>{sitting}</Text>
              </Animated.View>
            ))}
            <Animated.Text
              key={`${course.code}-count`}
              entering={reducedMotion ? undefined : FadeInDown.duration(320).delay(260)}
              exiting={reducedMotion ? undefined : FadeOut.duration(140)}
              style={styles.count}
            >
              {course.paperCount} papers for {course.code}
            </Animated.Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    height: 46,
    borderRadius: 12,
    backgroundColor: "#F2F2F7",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  fieldText: { fontSize: 17, color: INK, letterSpacing: -0.2 },
  placeholder: { color: "#8E8E93" },
  caret: { width: 2, height: 20, borderRadius: 1, backgroundColor: BRAND, marginLeft: -6 },

  // Fixed height so the page never jumps as results come and go.
  results: { height: 214, marginTop: 10, gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0,0,0,0.10)",
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(13,135,225,0.10)",
  },
  rowCode: { fontSize: 13, fontWeight: "600", color: BRAND },
  rowName: { fontSize: 15, fontWeight: "500", color: INK, marginTop: 1 },
  rowSitting: { fontSize: 13, color: SECONDARY },
  count: { fontSize: 13, color: SECONDARY, marginTop: 2, marginLeft: 4 },
});
