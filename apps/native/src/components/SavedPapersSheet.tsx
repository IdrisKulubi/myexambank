import React, { useRef } from "react";
import { FlatList, Modal, Platform, Pressable, RefreshControl, StatusBar, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { type Href, useRouter } from "expo-router";
import PaperRow from "./PaperRow";
import OfflineBanner from "./OfflineBanner";
import { PaperPeekProvider } from "./PaperPeek";
import { useSavedPapers } from "../lib/saved";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";
import { usePullRefresh } from "../lib/use-pull-refresh";

const ANDROID_TOP = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

/**
 * Me → Saved Papers, as a native page sheet that slides up from the bottom
 * (swipe down or tap ✕ to close), laid out like Apple's own sheets: a round
 * close button, a large title, then an inset-grouped list.
 *
 * Opening a paper closes the sheet and pushes the paper underneath, so the
 * sheet leaves the way it came (down) and the paper is already there.
 */
export default function SavedPapersSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const saved = useSavedPapers();
  const pull = usePullRefresh(saved.refetch);
  const papers = saved.data ?? [];

  // The paper is pushed only after the sheet has finished sliding away
  // (iOS onDismiss). Navigating while the sheet is still presented can leave
  // it stranded on screen. Android has no onDismiss, so push right away there.
  const pending = useRef<string | null>(null);

  function openPaper(id: string) {
    if (Platform.OS === "ios") {
      pending.current = id;
      onClose();
    } else {
      onClose();
      router.push(`/papers/${id}` as Href);
    }
  }

  function onDismiss() {
    const id = pending.current;
    pending.current = null;
    if (id) router.push(`/papers/${id}` as Href);
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      <PaperPeekProvider>
        <View style={styles.container}>
          <View style={styles.topBar}>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [styles.close, pressed && { opacity: 0.6, transform: [{ scale: 0.94 }] }]}
            >
              <Feather name="x" size={22} color={colors.label} />
            </Pressable>
          </View>

          <FlatList
            data={papers}
            keyExtractor={(p) => p.id}
            ListHeaderComponent={
              <>
                <Text style={styles.title} accessibilityRole="header">
                  Saved Papers
                </Text>
                {papers.length ? (
                  <Text style={styles.subtitle}>
                    {papers.length} {papers.length === 1 ? "paper" : "papers"} · Touch and hold for more
                  </Text>
                ) : null}
                <OfflineBanner detail="Showing your saved list from this phone." />
              </>
            }
            renderItem={({ item, index }) => (
              <PaperRow
                paper={item}
                first={index === 0}
                last={index === papers.length - 1}
                onPress={() => openPaper(item.id)}
                onOpenFromMenu={() => openPaper(item.id)}
              />
            )}
            ListEmptyComponent={
              saved.isPending ? undefined : (
                <View style={styles.empty}>
                  <Ionicons name="bookmark-outline" size={40} color={colors.tertiaryLabel} />
                  <Text style={[type.title3, { marginTop: 12, textAlign: "center" }]}>No saved papers yet</Text>
                  <Text style={[type.subheadline, { marginTop: 4, textAlign: "center" }]}>
                    Touch and hold any paper, or tap the bookmark on a paper, to keep it here.
                  </Text>
                </View>
              )
            }
            refreshControl={
              <RefreshControl {...pull} />
            }
            contentContainerStyle={{ paddingBottom: 40 }}
          />
        </View>
      </PaperPeekProvider>
    </Modal>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.groupedBackground, paddingTop: ANDROID_TOP },
    topBar: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
    close: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.fill,
    },
    title: {
      ...StyleSheet.flatten(type.largeTitle),
      letterSpacing: -0.4,
      paddingHorizontal: grouped.inset + 4,
      paddingTop: 6,
    },
    subtitle: {
      ...StyleSheet.flatten(type.footnote),
      paddingHorizontal: grouped.inset + 4,
      paddingTop: 2,
      paddingBottom: 14,
    },
    empty: { alignItems: "center", paddingHorizontal: 40, paddingTop: 80 },
  });
