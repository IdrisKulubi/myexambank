import { Stack } from "expo-router";
import { detailOptions, largeTitleOptions } from "../../../lib/header-options";
import { useTheme } from "../../../theme/ThemeProvider";

/** Each tab owns a native stack: large title on the root, inline title when pushed. */
export default function TabStackLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={detailOptions(colors)}>
      <Stack.Screen name="index" options={largeTitleOptions(colors)} />
    </Stack>
  );
}
