import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInLeft,
  FadeInRight,
  FadeOut,
  FadeOutLeft,
  FadeOutRight,
  LinearTransition,
  ZoomIn,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  KINDS,
  NOTIFY,
  REASONS,
  isSurveyDue,
  setSurveyShowing,
  submitSurvey,
  type SurveyStep,
  type SurveySubmission,
} from "../lib/survey";
import { type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * "Would you want your school's opportunities here?" — a short survey in a bottom
 * sheet that grows and shrinks with each step. Shown once per student when the app
 * opens; it stays up until the student reaches the end (there is no Skip).
 *
 *   intro → q1 ─ yes → y1 kinds → y2 notify → y3 comment → thanks
 *              └ no  → n1 reasons → n2 comment → thanks
 *
 * On q1 the question card can also be swiped: right for yes, left for not really.
 * Option keys and steps match apps/web/src/lib/surveys.ts.
 */

const SHOW_DELAY_MS = 900; // let the first screen settle before the sheet rises
const SPRING = { dampingRatio: 1, duration: 450 } as const;
const BOUNCY = { dampingRatio: 0.72, duration: 500 } as const;

/** Mounted once in the signed-in app. Decides whether the survey is due, then shows it. */
export default function OpportunitiesSurvey() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      if (await isSurveyDue()) {
        if (cancelled) return;
        setSurveyShowing(true);
        setVisible(true);
      }
    }, SHOW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);

  if (!visible) return null;
  return <SurveySheet onClosed={() => setVisible(false)} />;
}

// ---------------------------------------------------------------------------

type Path = "yes" | "no" | null;

function stepsFor(path: Path): SurveyStep[] {
  if (path === "yes") return ["intro", "cv", "q1", "y1", "y2", "y3", "thanks"];
  if (path === "no") return ["intro", "cv", "q1", "n1", "n2", "thanks"];
  return ["intro", "cv", "q1"];
}

function SurveySheet({ onClosed }: { onClosed: () => void }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const [path, setPath] = useState<Path>(null);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [kinds, setKinds] = useState<string[]>([]);
  const [reasons, setReasons] = useState<string[]>([]);
  const [notify, setNotify] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const shownAt = useRef(Date.now());
  const closing = useRef(false);

  const steps = stepsFor(path);
  const step = steps[index];

  // Sheet rises from the bottom; the app behind dims.
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = reducedMotion ? withTiming(1, { duration: 200 }) : withSpring(1, SPRING);
  }, [enter, reducedMotion]);
  const backdropStyle = useAnimatedStyle(() => ({ opacity: enter.value * 0.4 }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - enter.value) * screenH * 0.8 }],
    opacity: reducedMotion ? enter.value : 1,
  }));

  // The direction is rendered first, so the leaving step slides out the right way;
  // the step (and any path change) follows on the next frame.
  const go = useCallback((to: number, direction: 1 | -1, then?: () => void) => {
    setDir(direction);
    requestAnimationFrame(() => {
      then?.();
      setIndex(to);
    });
  }, []);

  const next = useCallback(() => go(index + 1, 1), [go, index]);

  const back = useCallback(() => {
    if (index === 0 || step === "thanks") return;
    const prev = steps[index - 1];
    go(index - 1, -1, prev === "q1" ? () => setPath(null) : undefined);
  }, [go, index, step, steps]);

  const answer = useCallback(
    (yes: boolean) => {
      go(3, 1, () => setPath(yes ? "yes" : "no"));
    },
    [go],
  );

  const close = useCallback(
    (body: SurveySubmission) => {
      if (closing.current) return;
      closing.current = true;
      void submitSurvey({ ...body, durationMs: Date.now() - shownAt.current });
      enter.value = withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) scheduleOnRN(onClosed);
      });
    },
    [enter, onClosed],
  );

  const interested = path === null ? null : path === "yes";
  const answers = {
    ...(path === "yes" ? { kinds, ...(notify ? { notify } : {}) } : {}),
    ...(path === "no" ? { reasons } : {}),
  };

  const finish = () => close({ status: "completed", interested, answers, comment: comment.trim() || null });

  const toggle = (list: string[], set: (v: string[]) => void, key: string) =>
    set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  const progressTotal = path ? steps.length - 2 : 5; // cv … last question (intro and thanks excluded)
  const progressDone = Math.max(0, Math.min(index, progressTotal));

  const entering = reducedMotion ? FadeIn.duration(150) : (dir > 0 ? FadeInRight : FadeInLeft).duration(380);
  const exiting = reducedMotion ? FadeOut.duration(100) : (dir > 0 ? FadeOutLeft : FadeOutRight).duration(160);
  const layout = reducedMotion ? undefined : LinearTransition.springify().damping(24).stiffness(240);

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={back}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Animated.View
            layout={layout}
            style={[styles.sheet, { marginBottom: Math.max(insets.bottom - 18, 8) }, sheetStyle]}
            accessibilityViewIsModal
          >
            <View style={styles.grabber} />
            <View style={styles.topBar}>
              <PressableScale
                onPress={back}
                disabled={index === 0 || step === "thanks"}
                accessibilityRole="button"
                accessibilityLabel="Back"
                style={[styles.circleBtn, (index === 0 || step === "thanks") && styles.hidden]}
              >
                <Ionicons name="chevron-back" size={20} color={colors.label} />
              </PressableScale>
              <View style={styles.segments} accessibilityLabel={`Step ${progressDone} of ${progressTotal}`}>
                {Array.from({ length: progressTotal }, (_, i) => (
                  <Segment key={i} filled={i < progressDone} />
                ))}
              </View>
              {/* Same width as Back, so the progress bar stays centred. */}
              <View style={[styles.circleBtn, styles.hidden]} pointerEvents="none" importantForAccessibility="no" />
            </View>

            <Animated.View key={step} entering={entering} exiting={exiting} style={styles.panel}>
              {step === "intro" && (
                <>
                  <InboxToApp />
                  <Text style={styles.title} accessibilityRole="header">
                    Internships and jobs, all in one place
                  </Text>
                  <Text style={styles.body}>
                    Your school emails students about internships, jobs and competitions, and they&apos;re easy to
                    miss. We&apos;re thinking of showing them here in MyExamHub. What do you think?
                  </Text>
                  <PrimaryButton label="Tell us" onPress={next} />
                </>
              )}

              {step === "cv" && (
                <>
                  <CvTailor />
                  <Text style={styles.eyebrow}>Also on the way</Text>
                  <Text style={styles.title} accessibilityRole="header">
                    A CV that gets you noticed
                  </Text>
                  <Text style={styles.body}>
                    Pick a template and our AI helps you write the rest. Found an internship you like? One tap and
                    your CV is tailored to it.
                  </Text>
                  <PrimaryButton label="Sounds good" onPress={next} />
                </>
              )}

              {step === "q1" && <QuestionStep onAnswer={answer} />}

              {(step === "y1" || step === "n1") && (
                <>
                  <Text style={styles.title} accessibilityRole="header">
                    {step === "y1" ? "What would you want to see?" : "Fair enough. What's holding you back?"}
                  </Text>
                  <Text style={styles.body}>Pick any that fit.</Text>
                  <View style={styles.group}>
                    {(step === "y1" ? KINDS : REASONS).map((o, i, arr) => {
                      const list = step === "y1" ? kinds : reasons;
                      const on = list.includes(o.key);
                      return (
                        <Pressable
                          key={o.key}
                          onPress={() => toggle(list, step === "y1" ? setKinds : setReasons, o.key)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          style={({ pressed }) => [
                            styles.row,
                            i < arr.length - 1 && styles.rowDivider,
                            pressed && { backgroundColor: colors.cellPressed },
                          ]}
                        >
                          <Text style={[type.body, { flex: 1 }]}>{o.label}</Text>
                          <CheckDot on={on} />
                        </Pressable>
                      );
                    })}
                  </View>
                  <PrimaryButton
                    label="Continue"
                    onPress={next}
                    disabled={(step === "y1" ? kinds : reasons).length === 0}
                  />
                </>
              )}

              {step === "y2" && (
                <>
                  <Text style={styles.title} accessibilityRole="header">
                    How should we tell you about new ones?
                  </Text>
                  <View style={{ gap: 10, marginTop: 4 }}>
                    {NOTIFY.map((o) => {
                      const on = notify === o.key;
                      return (
                        <PressableScale
                          key={o.key}
                          onPress={() => {
                            setNotify(o.key);
                            setTimeout(next, 280);
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          style={[styles.option, on && { borderColor: colors.tint }]}
                        >
                          <View style={[styles.optionIcon, on && { backgroundColor: colors.tint }]}>
                            <Ionicons name={o.icon} size={20} color={on ? colors.onTint : colors.tint} />
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={type.headline}>{o.label}</Text>
                            <Text style={type.subheadline}>{o.sub}</Text>
                          </View>
                        </PressableScale>
                      );
                    })}
                  </View>
                </>
              )}

              {(step === "y3" || step === "n2") && (
                <>
                  <Text style={styles.title} accessibilityRole="header">
                    {step === "y3" ? "Anything that would make it more useful?" : "What would make it worth it for you?"}
                  </Text>
                  <Text style={styles.body}>Optional. One line is plenty.</Text>
                  <TextInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder={step === "y3" ? "e.g. Filter by my department" : "e.g. Only show things for my course"}
                    placeholderTextColor={colors.tertiaryLabel}
                    style={[type.body, styles.input]}
                    multiline
                    maxLength={500}
                    textAlignVertical="top"
                    accessibilityLabel="Your comment, optional"
                  />
                  <PrimaryButton label={comment.trim() ? "Send" : "Nothing to add"} onPress={next} />
                </>
              )}

              {step === "thanks" && (
                <View style={styles.thanks} accessibilityLiveRegion="polite">
                  <Animated.View
                    entering={reducedMotion ? undefined : ZoomIn.springify().damping(12).delay(120)}
                    style={styles.check}
                  >
                    <Ionicons name="checkmark" size={44} color="#FFFFFF" />
                  </Animated.View>
                  <Text style={[styles.title, { textAlign: "center" }]} accessibilityRole="header">
                    You&apos;re in the loop
                  </Text>
                  <Text style={[styles.body, { textAlign: "center" }]}>
                    {path === "no"
                      ? "Thanks for being straight with us. It stops us building things nobody wants."
                      : "We'll tell you the moment opportunities go live."}
                  </Text>
                  <View style={styles.thanksAction}>
                    <PrimaryButton label="Back to my papers" onPress={finish} />
                  </View>
                </View>
              )}
            </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// The main question: a card you can swipe, plus two big answer tiles.

const SWIPE_COMMIT = 110;

function QuestionStep({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const answered = useRef(false);

  const commit = useCallback(
    (yes: boolean) => {
      if (answered.current) return;
      answered.current = true;
      onAnswer(yes);
    },
    [onAnswer],
  );

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-20, 20],
    onUpdate: (e) => {
      "worklet";
      x.value = e.translationX;
    },
    onDeactivate: (e) => {
      "worklet";
      // Where the flick is heading, not just where the finger let go.
      const projected = e.translationX + ((e.velocityX / 1000) * 0.99) / (1 - 0.99);
      if (Math.abs(projected) > SWIPE_COMMIT) {
        const yes = projected > 0;
        x.value = withSpring((yes ? 1 : -1) * width * 1.2, { ...SPRING, velocity: e.velocityX });
        scheduleOnRN(commit, yes);
      } else {
        x.value = withSpring(0, { ...BOUNCY, velocity: e.velocityX });
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${x.value / 22}deg` }],
  }));

  const tap = (yes: boolean) => {
    x.value = withSpring((yes ? 1 : -1) * 18, BOUNCY);
    setTimeout(() => commit(yes), 180);
  };

  return (
    <>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.qCard, cardStyle]} accessible accessibilityRole="header">
          <Stamp x={x} yes />
          <Stamp x={x} yes={false} />
          <Text style={styles.title}>Would you like to see these opportunities in MyExamHub?</Text>
          <Text style={styles.body}>Be honest. &ldquo;No&rdquo; is just as useful.</Text>
          <View style={styles.swipeHint}>
            <Ionicons name="swap-horizontal" size={16} color={colors.secondaryLabel} />
            <Text style={type.footnote}>Swipe the card, or tap an answer</Text>
          </View>
        </Animated.View>
      </GestureDetector>
      <View style={styles.tiles}>
        <AnswerTile x={x} yes onPress={() => tap(true)} />
        <AnswerTile x={x} yes={false} onPress={() => tap(false)} />
      </View>
    </>
  );
}

function Stamp({ x, yes }: { x: SharedValue<number>; yes: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(yes ? x.value : -x.value, [10, 80], [0, 1], Extrapolation.CLAMP),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.stamp, yes ? styles.stampYes : styles.stampNo, style]}
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.stampText, { color: yes ? "#1F9D49" : "#C2410C" }]}>{yes ? "YES" : "NOT REALLY"}</Text>
    </Animated.View>
  );
}

/** Big answer button; grows as the card is dragged toward its side. */
function AnswerTile({ x, yes, onPress }: { x: SharedValue<number>; yes: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const lean = useAnimatedStyle(() => {
    const toward = interpolate(yes ? x.value : -x.value, [-120, 0, 120], [-1, 0, 1], Extrapolation.CLAMP);
    return {
      transform: [{ scale: 1 + toward * 0.05 }],
      opacity: 1 + Math.min(toward, 0) * 0.5,
    };
  });
  const fg = yes ? colors.onTint : colors.label;
  return (
    <Animated.View style={[{ flex: 1 }, lean]}>
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        style={[styles.tile, { backgroundColor: yes ? colors.tint : colors.fill }]}
      >
        <Ionicons name={yes ? "checkmark" : "close"} size={30} color={fg} />
        <Text style={[styles.tileText, { color: fg }]}>{yes ? "Yes, bring them in" : "Not for me"}</Text>
      </PressableScale>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Small pieces

/** Intro picture: envelopes leave an inbox and land in the MyExamHub icon, on a loop. */
function InboxToApp() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const reducedMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) return;
    t.value = withRepeat(withTiming(1, { duration: 2700, easing: Easing.linear }), -1, false);
  }, [reducedMotion, t]);
  return (
    <View style={styles.art} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.artInbox}>
        <Ionicons name="file-tray-outline" size={30} color={colors.secondaryLabel} />
      </View>
      {!reducedMotion &&
        ["#F59E0B", "#10B981", "#8B5CF6"].map((c, i) => <Envelope key={c} t={t} offset={i / 3} color={c} />)}
      <View style={styles.artApp}>
        <Ionicons name="document-text" size={34} color="#FFFFFF" />
      </View>
    </View>
  );
}

/**
 * CV slide picture, on a loop: a job post flies into a CV, the AI sweeps over it,
 * the lines that matter light up and a "Tailored" badge pops on.
 */
function CvTailor() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const reducedMotion = useReducedMotion();
  const t = useSharedValue(reducedMotion ? 0.8 : 0);
  useEffect(() => {
    if (reducedMotion) return;
    t.value = withRepeat(withTiming(1, { duration: 4200, easing: Easing.linear }), -1, false);
  }, [reducedMotion, t]);

  const C = Extrapolation.CLAMP;
  const job = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.12, 0.22, 0.34], [0, 1, 1, 0], C),
    transform: [
      { translateX: interpolate(t.value, [0, 0.12, 0.22, 0.34], [30, 0, 0, -110], C) },
      { translateY: interpolate(t.value, [0.22, 0.34], [0, 18], C) },
      { scale: interpolate(t.value, [0.22, 0.34], [1, 0.55], C) },
    ],
  }));
  const ai = useAnimatedStyle(() => {
    const on = interpolate(t.value, [0.28, 0.34, 0.6, 0.66], [0, 1, 1, 0], C);
    return { transform: [{ scale: 1 + on * 0.12 * (0.5 + 0.5 * Math.sin(t.value * 60)) }], opacity: 0.55 + on * 0.45 };
  });
  const sweep = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.32, 0.36, 0.58, 0.62], [0, 1, 1, 0], C),
    transform: [{ translateX: interpolate(t.value, [0.32, 0.62], [-40, 160], C) }],
  }));
  const lit = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.48, 0.62, 0.9, 1], [0, 1, 1, 0], C),
  }));
  const badge = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0.64, 0.68, 0.9, 1], [0, 1, 1, 0], C),
    transform: [{ scale: interpolate(t.value, [0.64, 0.72, 0.76], [0.3, 1.12, 1], C) }],
  }));

  const line = (w: number, key: string, highlight?: boolean) => (
    <View key={key} style={[styles.cvLine, { width: w }]}>
      {highlight ? <Animated.View style={[StyleSheet.absoluteFill, styles.cvLineLit, lit]} /> : null}
    </View>
  );

  return (
    <View style={styles.cvArt} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.cvDoc}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <View style={styles.cvAvatar} />
          <View style={{ gap: 4 }}>
            <View style={[styles.cvLine, { width: 64, height: 7, backgroundColor: colors.secondaryLabel }]} />
            <View style={[styles.cvLine, { width: 44 }]} />
          </View>
        </View>
        {line(118, "a", true)}
        {line(96, "b")}
        {line(110, "c", true)}
        {line(84, "d")}
        {line(102, "e")}
        <Animated.View style={[styles.cvSweep, sweep]} />
        <Animated.View style={[styles.cvBadge, badge]}>
          <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
          <Text style={styles.cvBadgeText}>Tailored</Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.cvJob, job]}>
        <Ionicons name="briefcase" size={14} color={colors.tint} />
        <Text style={styles.cvJobText}>Marketing intern</Text>
      </Animated.View>
      <Animated.View style={[styles.cvAi, ai]}>
        <Ionicons name="sparkles" size={22} color="#FFFFFF" />
      </Animated.View>
    </View>
  );
}

const TRAVEL = 170;

function Envelope({ t, offset, color }: { t: SharedValue<number>; offset: number; color: string }) {
  const styles = useThemedStyles(makeStyles);
  const style = useAnimatedStyle(() => {
    const p = (t.value + offset) % 1;
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // ease in-out
    return {
      opacity: interpolate(p, [0, 0.12, 0.85, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: e * TRAVEL },
        { translateY: -Math.sin(e * Math.PI) * 44 },
        { rotate: `${interpolate(e, [0, 0.5, 1], [-8, 4, 0])}deg` },
        { scale: interpolate(e, [0, 0.5, 1], [0.7, 1, 0.45]) },
      ],
    };
  });
  return (
    <Animated.View style={[styles.envelope, { backgroundColor: color }, style]}>
      <Ionicons name="mail" size={18} color="#FFFFFF" />
    </Animated.View>
  );
}

function Segment({ filled }: { filled: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const v = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    v.value = withSpring(filled ? 1 : 0, SPRING);
  }, [filled, v]);
  const fill = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, fill]} />
    </View>
  );
}

function CheckDot({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const s = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (on) {
      s.value = 0.6;
      s.value = withSpring(1, BOUNCY);
    }
  }, [on, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View
      style={[styles.checkDot, on ? { backgroundColor: colors.tint, borderColor: colors.tint } : null, style]}
    >
      {on ? <Ionicons name="checkmark" size={15} color={colors.onTint} /> : null}
    </Animated.View>
  );
}

/** Pressable that dips on touch-down and springs back, like a physical button. */
function PressableScale({
  style,
  children,
  ...rest
}: Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        if (!reducedMotion) s.value = withTiming(0.96, { duration: 90 });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reducedMotion) s.value = withSpring(1, { dampingRatio: 1, duration: 250 });
        rest.onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, anim]}>{children}</Animated.View>
    </Pressable>
  );
}

function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.primary, disabled && { opacity: 0.35 }]}
    >
      <Text style={styles.primaryText}>{label}</Text>
    </PressableScale>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) =>
  StyleSheet.create({
    fill: { flex: 1, justifyContent: "flex-end" },
    backdrop: { backgroundColor: "#000000" },
    hidden: { opacity: 0 },
    sheet: {
      marginHorizontal: 8,
      borderRadius: 36,
      borderCurve: "continuous",
      backgroundColor: colors.groupedBackground,
      paddingHorizontal: 20,
      paddingBottom: 20,
      overflow: "hidden",
      shadowColor: "#000000",
      shadowOpacity: 0.2,
      shadowRadius: 30,
      shadowOffset: { width: 0, height: -6 },
      elevation: 24,
    },
    grabber: {
      alignSelf: "center",
      width: 36,
      height: 5,
      borderRadius: 3,
      marginTop: 8,
      backgroundColor: colors.tertiaryLabel,
    },
    topBar: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8, marginBottom: 16 },
    circleBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.fill,
      alignItems: "center",
      justifyContent: "center",
    },
    segments: { flex: 1, flexDirection: "row", gap: 4 },
    segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.fill, overflow: "hidden" },
    segmentFill: { height: "100%", backgroundColor: colors.tint, borderRadius: 2 },
    panel: { gap: 12 },
    title: { fontSize: 28, lineHeight: 33, fontWeight: "700", letterSpacing: -0.4, color: colors.label },
    body: { ...StyleSheet.flatten(type.callout), color: colors.secondaryLabel, lineHeight: 22 },
    primary: {
      height: 54,
      borderRadius: 27,
      backgroundColor: colors.tint,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 8,
    },
    primaryText: { fontSize: 17, fontWeight: "600", color: colors.onTint },
    group: { backgroundColor: colors.cell, borderRadius: 16, overflow: "hidden", marginTop: 2 },
    row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
    checkDot: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.tertiaryLabel,
      alignItems: "center",
      justifyContent: "center",
    },
    option: {
      minHeight: 66,
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 18,
      borderWidth: 2,
      borderColor: "transparent",
      backgroundColor: colors.cell,
    },
    optionIcon: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: colors.tintSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    input: {
      minHeight: 120,
      maxHeight: 180,
      borderRadius: 16,
      backgroundColor: colors.cell,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 14,
    },
    thanks: { alignItems: "center", gap: 12, paddingTop: 8 },
    // Centred column above would shrink the button to its label; keep it full width.
    thanksAction: { alignSelf: "stretch", marginTop: 4 },
    check: {
      width: 84,
      height: 84,
      borderRadius: 42,
      backgroundColor: colors.success,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 4,
    },
    qCard: {
      backgroundColor: colors.cell,
      borderRadius: 24,
      borderCurve: "continuous",
      padding: 20,
      paddingTop: 52,
      gap: 8,
      shadowColor: "#000000",
      shadowOpacity: 0.08,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    swipeHint: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
    stamp: { position: "absolute", top: 14, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 3 },
    stampYes: { left: 16, borderColor: "#1F9D49", transform: [{ rotate: "-10deg" }] },
    stampNo: { right: 16, borderColor: "#C2410C", transform: [{ rotate: "10deg" }] },
    stampText: { fontSize: 18, fontWeight: "800", letterSpacing: 0.5 },
    tiles: { flexDirection: "row", gap: 12, marginTop: 4 },
    tile: {
      height: 128,
      borderRadius: 22,
      borderCurve: "continuous",
      padding: 16,
      justifyContent: "space-between",
    },
    tileText: { fontSize: 19, lineHeight: 23, fontWeight: "700", letterSpacing: -0.2 },
    art: { height: 130, justifyContent: "center", marginBottom: 4 },
    eyebrow: { fontSize: 13, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", color: colors.tint },
    cvArt: { height: 150, maxWidth: 340, marginBottom: 2 },
    cvDoc: {
      position: "absolute",
      left: 8,
      top: 0,
      width: 150,
      height: 150,
      borderRadius: 14,
      borderCurve: "continuous",
      backgroundColor: colors.cell,
      padding: 12,
      gap: 7,
      overflow: "hidden",
      shadowColor: "#000000",
      shadowOpacity: 0.1,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    cvAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.tintSoft },
    cvLine: { height: 6, borderRadius: 3, backgroundColor: colors.fill, overflow: "hidden" },
    cvLineLit: { backgroundColor: colors.tint, borderRadius: 3 },
    cvSweep: { position: "absolute", top: 0, bottom: 0, width: 36, backgroundColor: colors.tintSoft },
    cvBadge: {
      position: "absolute",
      right: 8,
      bottom: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 10,
      backgroundColor: colors.success,
    },
    cvBadgeText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
    cvJob: {
      position: "absolute",
      right: 0,
      top: 18,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 14,
      backgroundColor: colors.cell,
      shadowColor: "#000000",
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    cvJobText: { fontSize: 14, fontWeight: "600", color: colors.label },
    cvAi: {
      position: "absolute",
      right: 56,
      top: 82,
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.tint,
      alignItems: "center",
      justifyContent: "center",
    },
    artInbox: {
      position: "absolute",
      left: 8,
      width: 62,
      height: 62,
      borderRadius: 18,
      backgroundColor: colors.cell,
      alignItems: "center",
      justifyContent: "center",
    },
    artApp: {
      position: "absolute",
      left: 8 + 31 + TRAVEL - 36,
      width: 74,
      height: 74,
      borderRadius: 20,
      backgroundColor: colors.tint,
      alignItems: "center",
      justifyContent: "center",
    },
    envelope: {
      position: "absolute",
      left: 8 + 31 - 20,
      width: 40,
      height: 28,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
    },
  });
