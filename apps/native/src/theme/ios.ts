import { StyleSheet } from "react-native";

/**
 * iOS system colors and text styles, in light and dark appearance, so every
 * screen speaks the same visual language as Apple's own apps. Font family is
 * left unset on purpose: React Native then uses the system font (SF Pro on
 * iOS, Roboto on Android), which ships optical sizing and size-specific
 * tracking.
 *
 * Don't import a palette directly in components: use `useTheme()` /
 * `useThemedStyles()` from ./ThemeProvider so screens follow the appearance.
 */
export const lightColors = {
  tint: "#0D87E1", // MyExamHub brand blue, used as the app's tint color
  tintSoft: "rgba(13,135,225,0.12)",
  onTint: "#FFFFFF",
  label: "#000000",
  secondaryLabel: "rgba(60,60,67,0.6)",
  tertiaryLabel: "rgba(60,60,67,0.3)",
  separator: "rgba(60,60,67,0.29)",
  groupedBackground: "#F2F2F7",
  cell: "#FFFFFF",
  cellPressed: "#E5E5EA",
  fill: "rgba(120,120,128,0.12)",
  destructive: "#FF3B30",
  catBadge: "#FF9500",
  /** systemGreen / systemOrange, used for upload status (Published / Pending). */
  success: "#34C759",
  warning: "#FF9500",
  /** Soft darkening used at the rim of scroll boxes. */
  edgeShade: "rgba(60,60,67,0.10)",
  edgeClear: "rgba(255,255,255,0)",
};

export type Colors = typeof lightColors;

/** Apple's dark system colors: true-black grouped background, elevated cells. */
export const darkColors: Colors = {
  tint: "#3D9BEA", // brand blue lifted a little so it keeps contrast on black
  tintSoft: "rgba(61,155,234,0.20)",
  onTint: "#FFFFFF",
  label: "#FFFFFF",
  secondaryLabel: "rgba(235,235,245,0.6)",
  tertiaryLabel: "rgba(235,235,245,0.3)",
  separator: "rgba(84,84,88,0.6)",
  groupedBackground: "#000000",
  cell: "#1C1C1E",
  cellPressed: "#2C2C2E",
  fill: "rgba(120,120,128,0.36)",
  destructive: "#FF453A",
  catBadge: "#FF9F0A",
  success: "#30D158",
  warning: "#FF9F0A",
  edgeShade: "rgba(0,0,0,0.38)",
  edgeClear: "rgba(28,28,30,0)",
};

export function makeType(c: Colors) {
  return StyleSheet.create({
    largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: "700", color: c.label },
    title2: { fontSize: 22, lineHeight: 28, fontWeight: "700", color: c.label },
    title3: { fontSize: 20, lineHeight: 25, fontWeight: "600", color: c.label },
    headline: { fontSize: 17, lineHeight: 22, fontWeight: "600", color: c.label },
    body: { fontSize: 17, lineHeight: 22, color: c.label },
    callout: { fontSize: 16, lineHeight: 21, color: c.label },
    subheadline: { fontSize: 15, lineHeight: 20, color: c.secondaryLabel },
    footnote: { fontSize: 13, lineHeight: 18, color: c.secondaryLabel },
    caption: { fontSize: 12, lineHeight: 16, color: c.secondaryLabel },
  });
}

export type TextStyles = ReturnType<typeof makeType>;

/** Standard inset-grouped list metrics (Settings / Mail style). */
export const grouped = {
  inset: 16,
  radius: 12, // iOS 26 grouped sections are rounder; 12 reads right on all versions
  rowMinHeight: 56,
};
