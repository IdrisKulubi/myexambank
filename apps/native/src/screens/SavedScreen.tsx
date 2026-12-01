import React from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { type Href, Stack, useRouter } from "expo-router";
import PaperRow from "../components/PaperRow";
import OfflineBanner from "../components/OfflineBanner";
import { usePaperMenu, useSavedPapers } from "../lib/saved";
import { type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/** Me → Saved Papers: everything the student bookmarked, newest first. Touch and hold a row to remove it. */
export default function SavedScreen() {
  const router = useRouter();
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const saved = useSavedPapers();
  const showMenu = usePaperMenu((p) => router.push(`/papers/${p.id}` as Href));
  const papers = saved.data ?? [];

  return (
    <>
      <Stack.Screen options={{ title: "Saved Papers" }} />
      <FlatList
        data={papers}
        keyExtractor={(p) => p.id}
        renderItem={({ item, index }) => (
          <PaperRow
            paper={item}
            first={index === 0}
            last={index === papers.length - 1}
            onPress={() => router.push(`/papers/${item.id}` as Href)}
            onLongPress={() => showMenu(item)}
          />
        )}
        ListHeaderComponent={<OfflineBanner detail="Showing your saved list from this phone." />}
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
        ListFooterComponent={
          papers.length > 0 ? <Text style={styles.hint}>Touch and hold a paper to remove it.</Text> : undefined
        }
        refreshControl={<RefreshControl refreshing={saved.isRefetching} onRefresh={() => void saved.refetch()} />}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) =>
  StyleSheet.create({
    empty: { alignItems: "center", paddingHorizontal: 40, paddingTop: 80 },
    hint: { ...StyleSheet.flatten(type.footnote), textAlign: "center", paddingTop: 16 },
  });
