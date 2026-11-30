import { StyleSheet } from "react-native";

/**
 * iOS system colors and text styles (light appearance), so every screen speaks
 * the same visual language as Apple's own apps. Font family is left unset on
 * purpose: React Native then uses the system font (SF Pro on iOS, Roboto on
 * Android), which ships optical sizing and size-specific tracking.
 */
export const colors = {
  tint: "#0D87E1", // MyExamHub brand blue, used as the app's tint color
  tintSoft: "rgba(13,135,225,0.12)",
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
} as const;

export const type = StyleSheet.create({
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: "700", color: colors.label },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: "700", color: colors.label },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: "600", color: colors.label },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600", color: colors.label },
  body: { fontSize: 17, lineHeight: 22, color: colors.label },
  callout: { fontSize: 16, lineHeight: 21, color: colors.label },
  subheadline: { fontSize: 15, lineHeight: 20, color: colors.secondaryLabel },
  footnote: { fontSize: 13, lineHeight: 18, color: colors.secondaryLabel },
  caption: { fontSize: 12, lineHeight: 16, color: colors.secondaryLabel },
});

/** Standard inset-grouped list metrics (Settings / Mail style). */
export const grouped = {
  inset: 16,
  radius: 12, // iOS 26 grouped sections are rounder; 12 reads right on all versions
  rowMinHeight: 56,
};
