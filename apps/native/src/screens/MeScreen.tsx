import React from "react";
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { authClient, signOut } from "../lib/auth-client";
import { getMe } from "../lib/api";
import { colors, grouped, type } from "../theme/ios";

/* Me tab: who you're signed in as, and signing out. Grouped like iOS Settings. */

const ROLE_LABEL: Record<string, string> = {
  uploader: "Student council uploader",
  admin: "Admin",
};

function initials(name?: string | null) {
  return (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function InfoRow({ label, value, first, last }: { label: string; value: string; first: boolean; last: boolean }) {
  return (
    <View style={[styles.row, first && styles.first, last && styles.last]}>
      <View style={[styles.rowBody, !last && styles.separator]}>
        <Text style={type.body}>{label}</Text>
        <Text style={[type.body, { color: colors.secondaryLabel, flexShrink: 1, textAlign: "right" }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export default function MeScreen() {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const role = me.data?.role;

  function confirmSignOut() {
    Alert.alert("Sign out of MyExamHub?", user?.email ?? undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          try {
            await signOut();
          } finally {
            queryClient.clear();
          }
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen options={{ title: "Me" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <View style={styles.profile}>
          {user?.image ? (
            <Image source={{ uri: user.image }} style={styles.avatar} accessibilityIgnoresInvertColors />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarText}>{initials(user?.name) || "?"}</Text>
            </View>
          )}
          <Text style={[type.title2, { marginTop: 12, textAlign: "center" }]}>{user?.name || "Student"}</Text>
          {user?.email ? <Text style={[type.subheadline, { marginTop: 2 }]}>{user.email}</Text> : null}
          {role && ROLE_LABEL[role] ? (
            <View style={styles.rolePill}>
              <Text style={styles.roleText}>{ROLE_LABEL[role]}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sectionHeader}>About</Text>
        <InfoRow label="Version" value={Constants.expoConfig?.version ?? "—"} first last />

        <View style={{ height: 28 }} />
        <Pressable
          onPress={confirmSignOut}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, styles.first, styles.last, pressed && { backgroundColor: colors.cellPressed }]}
        >
          <View style={[styles.rowBody, { justifyContent: "center" }]}>
            <Text style={[type.body, { color: colors.destructive }]}>Sign out</Text>
          </View>
        </Pressable>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  profile: { alignItems: "center", paddingTop: 8, paddingBottom: 8, paddingHorizontal: 24 },
  avatar: { width: 84, height: 84, borderRadius: 42 },
  avatarFallback: { backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 32, fontWeight: "600" },
  rolePill: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.tintSoft,
  },
  roleText: { fontSize: 13, fontWeight: "600", color: colors.tint },
  sectionHeader: {
    ...StyleSheet.flatten(type.footnote),
    textTransform: "uppercase",
    paddingHorizontal: grouped.inset + 16,
    paddingTop: 24,
    paddingBottom: 6,
  },
  row: {
    marginHorizontal: grouped.inset,
    backgroundColor: colors.cell,
    paddingLeft: 16,
    minHeight: 48,
  },
  first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
  last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
  rowBody: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 16,
    gap: 12,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
});
