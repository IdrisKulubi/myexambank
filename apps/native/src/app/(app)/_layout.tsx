import { ActivityIndicator, View } from "react-native";
import { Redirect, Stack } from "expo-router";
import { authClient } from "../../lib/auth-client";

export default function AppLayout() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "white" }}>
        <ActivityIndicator color="#0D87E1" />
      </View>
    );
  }

  if (!session) return <Redirect href="/sign-in" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
