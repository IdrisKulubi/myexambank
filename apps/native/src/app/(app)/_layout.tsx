import { View } from "react-native";
import LogoLoader from "../../components/LogoLoader";
import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { authClient } from "../../lib/auth-client";
import { useTheme } from "../../theme/ThemeProvider";
import { PaperPeekProvider } from "../../components/PaperPeek";
import FeatureRequestPrompt from "../../components/FeatureRequestPrompt";
import OpportunitiesSurvey from "../../components/OpportunitiesSurvey";

/*
 * Signed-in app: native tab bar.
 * On iOS 26 this is the system Liquid Glass tab bar (the same one WhatsApp and
 * Apple's apps use) — floating, translucent, content scrolls beneath it.
 * Older iOS gets the standard translucent bar; Android gets Material 3 nav.
 * Icons: SF Symbols on iOS (outline, filled when selected), Material on Android.
 */
export default function AppLayout() {
  const { data: session, isPending } = authClient.useSession();
  const { colors } = useTheme();

  if (isPending) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.groupedBackground }}>
        <LogoLoader size={72} />
      </View>
    );
  }

  if (!session) return <Redirect href="/sign-in" />;

  return (
    <PaperPeekProvider>
    <NativeTabs tintColor={colors.tint}>
      <NativeTabs.Trigger name="(papers)">
        <NativeTabs.Trigger.Icon sf="doc.text.magnifyingglass" md="find_in_page" />
        <NativeTabs.Trigger.Label>Papers</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="perks">
        <NativeTabs.Trigger.Icon sf={{ default: "gift", selected: "gift.fill" }} md="redeem" />
        <NativeTabs.Trigger.Label>Perks</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="me">
        <NativeTabs.Trigger.Icon
          sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }}
          md="account_circle"
        />
        <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
    <FeatureRequestPrompt />
    <OpportunitiesSurvey />
    </PaperPeekProvider>
  );
}
