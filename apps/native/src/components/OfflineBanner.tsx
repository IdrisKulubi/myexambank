import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { API_URL } from "../lib/auth-client";
import { probeConnection, useIsOnline } from "../lib/connectivity";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/**
 * Quiet notice shown only while the API is unreachable. It explains what the
 * user is looking at (saved content) and offers a manual retry; it goes away
 * by itself as soon as any request succeeds.
 */
export default function OfflineBanner({ detail = "Showing saved papers." }: { detail?: string }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const online = useIsOnline();
  const [checking, setChecking] = useState(false);
  if (online) return null;

  async function retry() {
    setChecking(true);
    await probeConnection(API_URL);
    setChecking(false);
  }

  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Feather name="wifi-off" size={18} color={colors.secondaryLabel} />
      <View style={{ flex: 1 }}>
        <Text style={type.headline}>You're offline</Text>
        <Text style={type.footnote}>{detail}</Text>
      </View>
      <Pressable
        onPress={() => void retry()}
        disabled={checking}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Try to reconnect"
        style={({ pressed }) => pressed && { opacity: 0.5 }}
      >
        {checking ? (
          <ActivityIndicator color={colors.tint} />
        ) : (
          <Text style={[type.body, { color: colors.tint }]}>Retry</Text>
        )}
      </Pressable>
    </View>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: grouped.inset,
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: grouped.radius,
    backgroundColor: colors.cell,
  },
});
