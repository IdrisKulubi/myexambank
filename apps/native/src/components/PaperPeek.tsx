import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { savePaperToDevice } from "../lib/download";
import { useSavedPapers, useToggleSaved } from "../lib/saved";
import type { Paper } from "../lib/types";
import { useTheme } from "../theme/ThemeProvider";
import { PaperRowContent } from "./PaperRow";

/*
 * Touch-and-hold on a paper → it lifts out of the list with a short menu,
 * modelled on iOS context menus (apple-design skill):
 *
 *  - Spatial consistency (§7): the preview starts at the row's exact on-screen
 *    rect and returns to it on dismiss; the menu grows out of the preview's
 *    leading corner and shrinks back into it.
 *  - Springs, critically damped (§4): a hold carries no momentum, so no bounce.
 *  - Interruptible (§3): every value animates from where it currently is, so
 *    tapping away mid-lift just reverses.
 *  - Dim to focus (§12): a scrim pushes the list back while the menu is up.
 *  - Feedback with causality (§13): Save fills the bookmark with a pop and
 *    the label turns to "Saved" before the menu tucks away.
 *  - Reduced motion (§14): no scaling, only fades.
 */

/** Hold duration before the lift. iOS uses ~0.5 s; slightly quicker feels right for lists. */
export const HOLD_MS = 380;

const SPRING = { dampingRatio: 1, duration: 380 } as const;
const OUT_MS = 300;
const MENU_W = 250;
const ITEM_H = 48;
const GAP = 10;
const LIFT = 1.03;

type Rect = { x: number; y: number; width: number; height: number };

type PeekRequest = {
  paper: Paper;
  rect: Rect;
  showCourse: boolean;
  /** Scale the row had reached while being held, so the preview takes over seamlessly. */
  startScale: number;
  onOpen: () => void;
};

type PeekContextValue = { open: (r: PeekRequest) => void; liftedId: string | null };

const PeekContext = createContext<PeekContextValue>({ open: () => undefined, liftedId: null });

export function usePaperPeek() {
  return useContext(PeekContext);
}

/**
 * Hosts the overlay. Mount one per presentation layer: around the tabs, and
 * again inside any native sheet (a sheet sits above the root overlay).
 */
export function PaperPeekProvider({ children }: { children: React.ReactNode }) {
  const [req, setReq] = useState<PeekRequest | null>(null);
  const open = useCallback((r: PeekRequest) => setReq(r), []);
  const value = useMemo(() => ({ open, liftedId: req?.paper.id ?? null }), [open, req]);
  return (
    <PeekContext.Provider value={value}>
      {children}
      {req ? <PeekOverlay key={req.paper.id + req.rect.y} req={req} onGone={() => setReq(null)} /> : null}
    </PeekContext.Provider>
  );
}

function PeekOverlay({ req, onGone }: { req: PeekRequest; onGone: () => void }) {
  const { colors, type, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const { data: saved } = useSavedPapers();
  const toggleSaved = useToggleSaved();
  const isSaved = !!saved?.some((p) => p.id === req.paper.id);
  const [justSaved, setJustSaved] = useState(false);
  const closing = useRef(false);

  const { rect } = req;
  const menuH = ITEM_H * 3;
  // Keep preview + menu on screen: slide the preview up if the menu wouldn't fit below.
  const minY = insets.top + 12;
  const maxY = screenH - insets.bottom - 16 - menuH - GAP - rect.height;
  const targetY = Math.max(minY, Math.min(rect.y, maxY));

  const p = useSharedValue(0);
  const cardScale = useSharedValue(reducedMotion ? 1 : req.startScale);
  const bookmark = useSharedValue(1);

  useEffect(() => {
    p.value = reducedMotion ? withTiming(1, { duration: 200 }) : withSpring(1, SPRING);
    if (!reducedMotion) cardScale.value = withSpring(LIFT, SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Reverse along the same path, then unmount; `after` runs once the overlay is gone. */
  const dismiss = useCallback(
    (after?: () => void) => {
      if (closing.current) return;
      closing.current = true;
      p.value = withTiming(0, { duration: OUT_MS });
      cardScale.value = reducedMotion ? 1 : withSpring(1, { dampingRatio: 1, duration: OUT_MS });
      setTimeout(() => {
        onGone();
        after?.();
      }, OUT_MS);
    },
    [onGone, p, cardScale, reducedMotion],
  );

  const scrimStyle = useAnimatedStyle(() => ({ opacity: p.value }));
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (targetY - rect.y) * p.value }, { scale: cardScale.value }],
    shadowOpacity: 0.22 * p.value,
  }));
  const menuStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.5, 1], [0, 1, 1]),
    transform: reducedMotion ? [] : [{ scale: interpolate(p.value, [0, 1], [0.4, 1]) }],
  }));
  const bookmarkStyle = useAnimatedStyle(() => ({ transform: [{ scale: bookmark.value }] }));

  function onSave() {
    if (closing.current) return;
    if (isSaved) {
      toggleSaved(req.paper, false);
      dismiss();
      return;
    }
    toggleSaved(req.paper, true);
    setJustSaved(true);
    if (!reducedMotion) {
      bookmark.value = withSequence(
        withTiming(1.35, { duration: 120 }),
        withSpring(1, { dampingRatio: 0.7, duration: 350 }),
      );
    }
    // Let the confirmation register, then tuck the menu away.
    setTimeout(() => dismiss(), 650);
  }

  function onOpen() {
    // Navigate only once this overlay is fully gone. If the row lives inside a
    // sheet, opening closes that sheet, and iOS can't dismiss a sheet while it
    // is still presenting this overlay (it gets stuck on screen, empty).
    dismiss(req.onOpen);
  }

  function onDownload() {
    // The share sheet / folder picker can only appear once this overlay is gone.
    dismiss(() => {
      savePaperToDevice(req.paper).catch((e: unknown) =>
        Alert.alert("Couldn't download paper", e instanceof Error ? e.message : "Please try again."),
      );
    });
  }

  const menuBg = isDark ? "#2C2C2E" : colors.cell;
  const items: {
    key: string;
    label: string;
    icon: React.ReactNode;
    onPress: () => void;
    destructive?: boolean;
  }[] = [
    {
      key: "save",
      label: justSaved ? "Saved" : isSaved ? "Remove from Saved" : "Save",
      destructive: isSaved && !justSaved,
      icon: (
        <Animated.View style={bookmarkStyle}>
          <Ionicons
            name={justSaved ? "bookmark" : isSaved ? "close-circle-outline" : "bookmark-outline"}
            color={isSaved && !justSaved ? colors.destructive : colors.tint}
          />
        </Animated.View>
      ),
      onPress: onSave,
    },
    {
      key: "open",
      label: "Open",
      icon: <Feather name="book-open" size={19} color={colors.label} />,
      onPress: onOpen,
    },
    {
      key: "download",
      label: "Download",
      icon: <Feather name="download" size={19} color={colors.label} />,
      onPress: onDownload,
    },
  ];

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

      {/* Lifted preview, starting exactly where the row was. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.card,
          {
            top: rect.y,
            left: rect.x,
            width: rect.width,
            minHeight: rect.height,
            backgroundColor: colors.cell,
          },
          cardStyle,
        ]}
      >
        <PaperRowContent paper={req.paper} showCourse={req.showCourse} separator={false} chevron={false} />
      </Animated.View>

      {/* Menu grows from the preview's leading corner. */}
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.menu,
          {
            top: targetY + rect.height * LIFT + GAP,
            left: rect.x + 4,
            transformOrigin: "left top",
          },
          menuStyle,
        ]}
      >
        <View style={[styles.menuClip, { backgroundColor: menuBg }]}>
        {items.map((it, i) => (
          <Pressable
            key={it.key}
            onPress={it.onPress}
            accessibilityRole="button"
            accessibilityLabel={it.label}
            style={({ pressed }) => [
              styles.item,
              i < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
              pressed && { backgroundColor: colors.cellPressed },
            ]}
          >
            <Text
              style={[type.body, { flex: 1 }, it.destructive && { color: colors.destructive }]}
              numberOfLines={1}
            >
              {it.label}
            </Text>
            {it.icon}
          </Pressable>
        ))}
        </View>
      </Animated.View>
    </OverlayHost>
  );
}

/**
 * iOS: a FullWindowOverlay draws in its own window above everything (tab bar,
 * sheets) without *presenting* a view controller. That matters: a presented
 * modal here would sit in iOS's presentation chain, and anything presented
 * right after the menu closes (the in-app PDF browser, a share sheet, closing
 * the Saved sheet) could get stuck half-shown and empty.
 * Android: a transparent Modal is a plain dialog and has no such problem.
 */
export function OverlayHost({ children, onRequestClose }: { children: React.ReactNode; onRequestClose: () => void }) {
  if (Platform.OS === "ios") {
    return (
      <FullWindowOverlay>
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          {children}
        </View>
      </FullWindowOverlay>
    );
  }
  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onRequestClose}
    >
      {children}
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    borderRadius: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 12,
  },
  menu: {
    position: "absolute",
    width: MENU_W,
    borderRadius: 14,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 10,
  },
  menuClip: { borderRadius: 14, overflow: "hidden" },
  item: {
    height: ITEM_H,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    gap: 12,
  },
});
