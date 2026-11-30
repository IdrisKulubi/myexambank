import { Stack } from "expo-router";
import { detailOptions, largeTitleOptions } from "../../../lib/header-options";

/** Each tab owns a native stack: large title on the root, inline title when pushed. */
export default function TabStackLayout() {
  return (
    <Stack screenOptions={detailOptions}>
      <Stack.Screen name="index" options={largeTitleOptions} />
    </Stack>
  );
}
