import { Platform } from "react-native";
import type { Colors } from "../theme/ios";

/** iOS 26+ draws Liquid Glass for bars and supports scroll edge effects. */
export const IS_LIQUID_GLASS =
  Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;

/**
 * Native large-title header used by every tab's root screen.
 *  - Content runs edge to edge, under the header and the tab bar.
 *  - iOS 26+: the system glass header + a soft scroll-edge effect, so content
 *    blurs and fades as it scrolls out under the top (and above the tab bar).
 *  - iOS < 26: translucent header with a system blur material.
 *  - Android: solid header matching the grouped background.
 * Screens must use contentInsetAdjustmentBehavior="automatic" on their scroll
 * view so the content starts below the large title.
 *
 * Functions of the palette so the bars follow light / dark appearance.
 */
export function largeTitleOptions(colors: Colors) {
  return {
    headerLargeTitle: true,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerTintColor: colors.tint,
    headerTitleStyle: { color: colors.label },
    headerLargeTitleStyle: { color: colors.label },
    contentStyle: { backgroundColor: colors.groupedBackground },
    ...(Platform.OS === "ios"
      ? IS_LIQUID_GLASS
        ? {
            headerTransparent: true,
            scrollEdgeEffects: { top: "soft", bottom: "soft" } as const,
          }
        : {
            headerTransparent: true,
            headerBlurEffect: "systemChromeMaterial" as const,
            headerLargeStyle: { backgroundColor: "transparent" },
          }
      : {
          headerStyle: { backgroundColor: colors.groupedBackground },
        }),
  };
}

/** Pushed detail screens: small inline title, same glass/blur behavior. */
export function detailOptions(colors: Colors) {
  return {
    ...largeTitleOptions(colors),
    headerLargeTitle: false,
    headerBackButtonDisplayMode: "minimal" as const,
  };
}
