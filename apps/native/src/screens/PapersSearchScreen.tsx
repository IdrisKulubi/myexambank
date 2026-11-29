import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { RFValue } from "react-native-responsive-fontsize";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Href, useRouter } from "expo-router";
import { authClient, signOut } from "../lib/auth-client";
import { listPapers, searchPapers } from "../lib/api";
import type { Paper } from "../lib/types";

function useDebounced<T>(value: T, ms = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function PapersSearchScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());

  const results = useQuery({
    queryKey: ["papers", "search", query],
    queryFn: () => searchPapers({ q: query }),
    enabled: !!query,
  });
  const recent = useInfiniteQuery({
    queryKey: ["papers", "recent"],
    queryFn: ({ pageParam }) => listPapers(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !query,
  });

  const recentPapers = useMemo(
    () => recent.data?.pages.flatMap((p) => p.papers) ?? [],
    [recent.data],
  );
  const active = query ? results : recent;
  const data = query ? (results.data ?? []) : recentPapers;
  const loading = active.isPending;

  function confirmSignOut() {
    Alert.alert("Sign out?", user?.email ?? undefined, [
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

  const renderItem = ({ item }: { item: Paper }) => (
    <TouchableOpacity
      activeOpacity={0.6}
      style={styles.item}
      onPress={() => router.push(`/papers/${item.id}` as Href)}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.code}>{item.courseCode ?? "—"}</Text>
        <Text style={styles.name} numberOfLines={2}>
          {item.courseName}
        </Text>
      </View>
      <View style={styles.right}>
        {item.kind === "cat" && <Text style={styles.badge}>CAT</Text>}
        <Text style={styles.sitting}>{item.sitting ?? ""}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={require("../assets/icons/logo2small.png")} style={styles.logo} />
      </View>

      <View style={styles.titleRow}>
        <Text style={styles.title}>Exam Bank</Text>
        <TouchableOpacity
          onPress={confirmSignOut}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Account and sign out"
        >
          {user?.image ? (
            <Image style={styles.avatar} source={{ uri: user.image }} />
          ) : (
            <Text style={styles.userName}>{user?.name?.split(" ")[0] || "Account"}</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <Feather name="search" size={20} color="grey" style={{ marginRight: 10 }} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Course code or name, e.g. BEE 3102"
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.searchInput}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Feather name="x" size={18} color="grey" />
          </TouchableOpacity>
        ) : null}
      </View>

      <Text style={styles.sectionLabel}>{query ? "Results" : "Latest papers"}</Text>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#0D87E1" />
      ) : active.isError && data.length === 0 ? (
        <View style={{ alignItems: "center" }}>
          <Text style={styles.empty}>
            {active.error instanceof Error ? active.error.message : "Something went wrong"}
          </Text>
          <TouchableOpacity onPress={() => active.refetch()} style={{ marginTop: 10 }}>
            <Text style={styles.retry}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : data.length === 0 ? (
        <Text style={styles.empty}>
          {query ? `No papers match “${query}”` : "No papers yet"}
        </Text>
      ) : (
        <FlatList
          data={data}
          renderItem={renderItem}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (!query && recent.hasNextPage && !recent.isFetchingNextPage) recent.fetchNextPage();
          }}
          ListFooterComponent={
            !query && recent.isFetchingNextPage ? (
              <ActivityIndicator style={{ margin: 16 }} color="#0D87E1" />
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "white" },
  header: { backgroundColor: "#0D87E1", height: 67, justifyContent: "center", alignItems: "center" },
  logo: { width: 46, height: 46, borderRadius: 20, resizeMode: "contain" },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 15,
    marginTop: 19,
  },
  title: { fontSize: RFValue(19), fontFamily: "MSemiBold", color: "#2D2D2D" },
  avatar: { width: 28, height: 28, borderRadius: 14 },
  userName: { fontFamily: "MMedium", fontSize: RFValue(13), color: "#0D87E1" },
  retry: { fontFamily: "MSemiBold", color: "#0D87E1" },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#C4C4C4",
    borderRadius: 10,
    padding: 10,
    marginHorizontal: 15,
    marginTop: 18,
  },
  searchInput: { flex: 1, fontSize: RFValue(14), fontFamily: "MRegular", color: "#2D2D2D" },
  sectionLabel: {
    marginTop: 20,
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
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(0,0,0,0.2)",
  },
  code: { fontFamily: "MSemiBold", fontSize: RFValue(13), color: "#0D87E1" },
  name: { fontFamily: "MRegular", fontSize: RFValue(14), color: "#2D2D2D", marginTop: 2 },
  right: { alignItems: "flex-end", marginLeft: 10 },
  sitting: { fontFamily: "MLight", fontSize: RFValue(12), color: "#555" },
  badge: {
    fontFamily: "MSemiBold",
    fontSize: RFValue(10),
    color: "white",
    backgroundColor: "#F59E0B",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    marginBottom: 4,
    overflow: "hidden",
  },
  empty: { textAlign: "center", marginTop: 40, color: "grey", fontFamily: "MLight" },
});
