import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { RFValue } from "react-native-responsive-fontsize";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import { getDownloadUrl, getPaper, isApiError, papersByCourse } from "../lib/api";
import type { Paper } from "../lib/types";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";

function formatSize(bytes: number) {
  return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} KB`;
}

export default function PaperScreen() {
  const router = useRouter();
  const { paperId } = useLocalSearchParams<{ paperId: string }>();
  const paperQuery = useQuery({
    queryKey: ["papers", "detail", paperId],
    queryFn: () => getPaper(paperId!),
    enabled: !!paperId,
  });
  const notFound = isApiError(paperQuery.error) && paperQuery.error.status === 404;
  // undefined = loading, null = not found / failed, Paper = loaded
  const paper: Paper | null | undefined =
    paperQuery.data ?? (paperQuery.isError ? null : undefined);
  const courseCode = paper?.courseCode ?? null;
  const othersQuery = useQuery({
    queryKey: ["papers", "by-course", courseCode],
    queryFn: () => papersByCourse(courseCode!),
    enabled: !!courseCode,
  });
  const others = othersQuery.data;
  const [opening, setOpening] = useState<string | null>(null);

  async function open(p: Paper) {
    try {
      setOpening(p.id);
      const { url } = await getDownloadUrl(p.id);
      // iOS renders PDFs in the in-app browser; Android hands them to a PDF viewer.
      if (Platform.OS === "ios") await WebBrowser.openBrowserAsync(url);
      else await Linking.openURL(url);
    } catch (e) {
      Alert.alert("Couldn't open paper", e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(null);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={require("../assets/icons/logo2small.png")} style={styles.logo} />
      </View>

      <View style={styles.topRow}>
        <TouchableOpacity onPress={() => router.back()}>
          <Image style={styles.back} source={require("../assets/icons/arrow-back.png")} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.code}>{paper?.courseCode ?? ""}</Text>
          <Text style={styles.name}>{paper?.courseName ?? (paper === null ? (notFound ? "Paper not found" : "Couldn't load paper") : "")}</Text>
        </View>
      </View>

      {paper === undefined ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#0D87E1" />
      ) : paper ? (
        <>
          <TouchableOpacity style={styles.openBtn} onPress={() => open(paper)} disabled={!!opening}>
            {opening === paper.id ? (
              <ActivityIndicator color="white" />
            ) : (
              <>
                <Feather name="file-text" size={18} color="white" />
                <Text style={styles.openText}>
                  Open {paper.sitting ?? "paper"} · {formatSize(paper.sizeBytes)}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.sectionLabel}>All sittings of this course</Text>
          <FlatList
            data={others ?? (courseCode ? [] : [paper])}
            keyExtractor={(p) => p.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.item, item.id === paper.id && styles.current]}
                onPress={() =>
                  item.id === paper.id ? open(item) : router.replace(`/papers/${item.id}` as Href)
                }
              >
                <Text style={styles.itemText}>
                  {item.sitting ?? item.fileName}
                  {item.kind === "cat" ? "  · CAT" : ""}
                </Text>
                {opening === item.id ? (
                  <ActivityIndicator color="#0D87E1" />
                ) : (
                  <Feather name="chevron-right" size={18} color="#999" />
                )}
              </TouchableOpacity>
            )}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "white" },
  header: { backgroundColor: "#0D87E1", height: 67, justifyContent: "center", alignItems: "center" },
  logo: { width: 46, height: 46, borderRadius: 20, resizeMode: "contain" },
  topRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 15, marginTop: 18 },
  back: { width: 20, height: 20, resizeMode: "contain" },
  code: { fontFamily: "MSemiBold", fontSize: RFValue(13), color: "#0D87E1" },
  name: { fontFamily: "MMedium", fontSize: RFValue(17), color: "#2D2D2D", marginTop: 2 },
  openBtn: {
    flexDirection: "row",
    backgroundColor: "#0D87E1",
    borderRadius: 8,
    marginHorizontal: 15,
    marginTop: 22,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  openText: { color: "white", fontFamily: "MMedium", fontSize: RFValue(14) },
  sectionLabel: {
    marginTop: 26,
    marginBottom: 6,
    paddingHorizontal: 15,
    fontFamily: "MMedium",
    color: "grey",
    fontSize: RFValue(12),
    textTransform: "uppercase",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(0,0,0,0.2)",
  },
  current: { backgroundColor: "#EEF6FD" },
  itemText: { fontFamily: "MRegular", fontSize: RFValue(14), color: "#2D2D2D" },
});
