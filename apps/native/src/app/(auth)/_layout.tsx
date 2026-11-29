import { Redirect, Stack } from "expo-router";
import { authClient } from "../../lib/auth-client";

export default function AuthLayout() {
  const { data: session, isPending } = authClient.useSession();

  // Don't block the sign-in form while the session check is pending; just
  // bounce signed-in users to the app once we know.
  if (!isPending && session) return <Redirect href="/" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
