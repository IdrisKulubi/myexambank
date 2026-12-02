import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type Href, Stack, useRouter } from "expo-router";
import { useMyUploads } from "../lib/upload";
import UploadSheet from "../components/UploadSheet";
import { useSavedPapers } from "../lib/saved";
import { authClient, signOut } from "../lib/auth-client";
import { clearQueryCache } from "../lib/offline-cache";
import { clearOfflinePapers } from "../lib/download";
import { clearViewed } from "../lib/viewed";
import { deleteAccount, getMe, NetworkError } from "../lib/api";
import { PRIVACY_URL, SUPPORT_EMAIL, TERMS_URL } from "../lib/links";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { type ThemePreference, useTheme, useThemedStyles } from "../theme/ThemeProvider";
import ReportProblemSheet from "../components/ReportProblemSheet";
import SavedPapersSheet from "../components/SavedPapersSheet";

/*
 * Me tab, grouped like iOS Settings: profile, help, legal, account actions
 * (sign out / delete account, App Store guideline 5.1.1(v)) and About last.
 */

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Automatic" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const APPEARANCE_LABEL: Record<ThemePreference, string> = {
  system: "Automatic",
  light: "Light",
  dark: "Dark",
};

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

function Section({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      {title ? (
        <Text style={styles.sectionHeader} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={{ height: 28 }} />
      )}
      {rows.map((row, i) =>
        React.isValidElement<RowPosition>(row)
          ? React.cloneElement(row, { first: i === 0, last: i === rows.length - 1 })
          : row,
      )}
      {footer ? <Text style={styles.sectionFooter}>{footer}</Text> : null}
    </View>
  );
}

type RowPosition = { first?: boolean; last?: boolean };

type RowProps = RowPosition & {
  label: string;
  value?: string;
  onPress?: () => void;
  /** Button-style row (Sign Out, Delete Account): centered label, no chevron. */
  centered?: boolean;
  destructive?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  /** Dropdown header: chevron points down when closed, up when open. */
  expanded?: boolean;
  /** Option inside an open dropdown: indented, no chevron. */
  indent?: boolean;
};

/** Plain text row as in iOS Settings > General > About: no icons, chevron for links. */
function Row({
  label,
  value,
  onPress,
  centered,
  destructive,
  loading,
  accessibilityHint,
  expanded,
  indent,
  first,
  last,
}: RowProps) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const content = (
    <View style={[styles.rowBody, indent && { paddingLeft: 12 }, centered && { justifyContent: "center" }, !last && styles.separator]}>
      {loading ? (
        <ActivityIndicator size="small" />
      ) : (
        <Text
          style={[type.body, !centered && { flex: 1 }, destructive && { color: colors.destructive }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}
      {value ? (
        <Text style={[type.body, { color: colors.secondaryLabel }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {expanded !== undefined ? (
        <Feather name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.tertiaryLabel} />
      ) : null}
      {onPress && !centered && expanded === undefined && !indent ? <Feather name="chevron-right" size={20} color={colors.tertiaryLabel} /> : null}
    </View>
  );

  const rowStyle = [styles.row, first && styles.first, last && styles.last];
  if (!onPress) {
    return (
      <View style={rowStyle} accessible accessibilityLabel={value ? `${label}, ${value}` : label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      accessibilityRole={centered || expanded !== undefined || indent ? "button" : "link"}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: !!loading, expanded }}
      style={({ pressed }) => [...rowStyle, pressed && { backgroundColor: colors.cellPressed }]}
    >
      {content}
    </Pressable>
  );
}

function openMail(subject: string, body = "") {
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  Linking.openURL(url).catch(() =>
    Alert.alert("No mail app found", `Email us at ${SUPPORT_EMAIL}.`),
  );
}

export default function MeScreen() {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const queryClient = useQueryClient();
  const [showSaved, setShowSaved] = useState(false);
  const { preference, setPreference } = useTheme();
  const { data: savedPapers } = useSavedPapers();
  const savedCount = savedPapers?.length ?? 0;
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  function toggleAppearance() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setAppearanceOpen((o) => !o);
  }
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const me = useQuery({ queryKey: ["me"], queryFn: getMe });
  const role = me.data?.role;
  const [deleting, setDeleting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const { data: myUploads } = useMyUploads();
  const pendingUploads = myUploads?.filter((u) => u.status === "pending").length ?? 0;

  const version = Constants.expoConfig?.version ?? "—";
  const build =
    Platform.OS === "ios" ? Constants.expoConfig?.ios?.buildNumber : Constants.expoConfig?.android?.versionCode;
  const versionLabel = build ? `${version} (${build})` : version;
  const deviceInfo = `\n\n—\nMyExamHub ${versionLabel} · ${Platform.OS} ${Platform.Version}`;

  async function signOutAndClear() {
    try {
      await signOut();
    } finally {
      queryClient.clear();
      clearQueryCache(); // don't leave one student's cached data for the next
      clearOfflinePapers();
      clearViewed();
    }
  }

  function confirmSignOut() {
    Alert.alert("Sign out of MyExamHub?", user?.email ?? undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOutAndClear() },
    ]);
  }

  async function runDelete() {
    setDeleting(true);
    try {
      await deleteAccount();
      await signOutAndClear();
    } catch (e) {
      setDeleting(false);
      Alert.alert(
        "Couldn't delete your account",
        e instanceof NetworkError
          ? "Check your connection and try again."
          : `Please try again. If it keeps failing, email ${SUPPORT_EMAIL} and we'll delete it for you.`,
      );
    }
  }

  function confirmDelete() {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your MyExamHub account and signs you out on all devices. Papers you uploaded stay available to other students but are no longer linked to you. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete account", style: "destructive", onPress: () => void runDelete() },
      ],
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Me" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 40 }}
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

        <Section>
          <Row
            label="Saved Papers"
            value={savedCount ? String(savedCount) : undefined}
            onPress={() => setShowSaved(true)}
          />
        </Section>

        <Section
          title="Share Papers"
          footer="Upload exams and CATs you have. They're checked before they appear in search."
        >
          <Row
            label="Upload a Paper"
            accessibilityHint="Opens a form to upload a PDF, Word file or photos"
            onPress={() => setUploading(true)}
          />
          <Row
            label="My Uploads"
            value={pendingUploads ? `${pendingUploads} pending` : myUploads?.length ? String(myUploads.length) : undefined}
            onPress={() => router.push("/me/uploads" as Href)}
          />
        </Section>

        <Section>
          <Row
            label="Appearance"
            value={APPEARANCE_LABEL[preference]}
            expanded={appearanceOpen}
            onPress={toggleAppearance}
            accessibilityHint="Shows the other appearance options"
          />
          {appearanceOpen
            ? APPEARANCE_OPTIONS.filter((o) => o.value !== preference).map((o) => (
                <Row
                  key={o.value}
                  label={o.label}
                  indent
                  onPress={() => {
                    setPreference(o.value);
                    toggleAppearance();
                  }}
                />
              ))
            : null}
        </Section>

        <Section title="Help & Feedback">
          <Row
            label="Contact Support"
            accessibilityHint="Opens your mail app"
            onPress={() => openMail("MyExamHub support", deviceInfo)}
          />
          <Row
            label="Report a Problem"
            accessibilityHint="Opens a form to report a paper or app problem"
            onPress={() => setReporting(true)}
          />
        </Section>

        <Section title="Legal">
          <Row label="Privacy Policy" onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_URL)} />
          <Row label="Terms of Use" onPress={() => void WebBrowser.openBrowserAsync(TERMS_URL)} />
        </Section>

        <Section>
          <Row label="Sign Out" centered destructive onPress={confirmSignOut} />
        </Section>

        <Section footer="Permanently deletes your account and the data linked to it.">
          <Row
            label="Delete Account"
            centered
            destructive
            loading={deleting}
            accessibilityHint="Permanently deletes your account after you confirm"
            onPress={confirmDelete}
          />
        </Section>

        <Section
          title="About"
          footer="MyExamHub · Past papers for Strathmore students"
        >
          <Row label="Version" value={versionLabel} />
        </Section>
      </ScrollView>
      <ReportProblemSheet visible={reporting} onClose={() => setReporting(false)} />
      <UploadSheet
        visible={uploading}
        onClose={() => setUploading(false)}
        onShowUploads={() => {
          setUploading(false);
          router.push("/me/uploads" as Href);
        }}
      />
      <SavedPapersSheet visible={showSaved} onClose={() => setShowSaved(false)} />
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  profile: { alignItems: "center", paddingTop: 8, paddingBottom: 4, paddingHorizontal: 24 },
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
  sectionFooter: {
    ...StyleSheet.flatten(type.footnote),
    paddingHorizontal: grouped.inset + 16,
    paddingTop: 8,
  },
  row: {
    marginHorizontal: grouped.inset,
    backgroundColor: colors.cell,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    minHeight: 48,
  },
  first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
  last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
  rowBody: {
    flex: 1,
    alignSelf: "stretch",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 14,
    gap: 8,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
});
