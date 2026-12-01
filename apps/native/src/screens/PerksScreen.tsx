import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { Stack } from "expo-router";
import { grouped, type Colors, type TextStyles } from "../theme/ios";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

/*
 * Perks tab: offers a student email / student status unlocks.
 * Settings-style grouped list with colored icon tiles. Descriptions are kept
 * deliberately general — each company runs its own programme and decides
 * eligibility — and every row links to the official page.
 */

type Perk = {
  name: string;
  detail: string;
  url: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  color: string;
};

const SECTIONS: { title: string; perks: Perk[] }[] = [
  {
    title: "Developer tools",
    perks: [
      {
        name: "GitHub Student Developer Pack",
        detail: "Free developer tools from GitHub and its partners",
        url: "https://education.github.com/pack",
        icon: "logo-github",
        color: "#1F2328",
      },
      {
        name: "GitHub Copilot for students",
        detail: "Free AI coding assistant for verified students",
        url: "https://github.com/education/students",
        icon: "sparkles",
        color: "#8250DF",
      },
      {
        name: "JetBrains for students",
        detail: "Free licences for IDEs like IntelliJ IDEA and PyCharm",
        url: "https://www.jetbrains.com/community/education/#students",
        icon: "code-slash",
        color: "#7B3FE4",
      },
      {
        name: "Azure for Students",
        detail: "Cloud credit from Microsoft, no credit card needed",
        url: "https://azure.microsoft.com/free/students/",
        icon: "logo-microsoft",
        color: "#0078D4",
      },
      {
        name: "Unity Student",
        detail: "Free yearly Unity Pro licence for game and 3D projects",
        url: "https://unity.com/products/unity-student",
        icon: "game-controller",
        color: "#222C37",
      },
      {
        name: "MongoDB for Students",
        detail: "Atlas credit and a free certification voucher via the GitHub pack",
        url: "https://www.mongodb.com/students",
        icon: "leaf",
        color: "#00684A",
      },
      {
        name: "Raycast Pro for students",
        detail: "50% off Raycast Pro, the Mac launcher with AI",
        url: "https://www.raycast.com/pricing",
        icon: "flash",
        color: "#FF6363",
      },
    ],
  },
  {
    title: "Learning & certifications",
    perks: [
      {
        name: "AWS Educate",
        detail: "Free cloud training, hands-on labs and badges from AWS",
        url: "https://aws.amazon.com/education/awseducate/",
        icon: "logo-amazon",
        color: "#FF9900",
      },
      {
        name: "IBM SkillsBuild",
        detail: "Free courses in AI, cloud and data with shareable credentials",
        url: "https://skillsbuild.org/university/students",
        icon: "school",
        color: "#0F62FE",
      },
      {
        name: "TryHackMe for students",
        detail: "20% off an annual Premium plan for cybersecurity labs",
        url: "https://tryhackme.com/students",
        icon: "shield-checkmark",
        color: "#212C42",
      },
      {
        name: "Hack The Box Academy",
        detail: "Student subscription for cybersecurity courses with a school email",
        url: "https://academy.hackthebox.com/faq",
        icon: "terminal",
        color: "#111927",
      },
    ],
  },
  {
    title: "AI",
    perks: [
      {
        name: "Google AI for students",
        detail: "A year of Google's Gemini student plan for eligible university students",
        url: "https://gemini.google/students/",
        icon: "logo-google",
        color: "#4285F4",
      },
    ],
  },
  {
    title: "Design",
    perks: [
      {
        name: "Figma for Education",
        detail: "Figma's education plan for students",
        url: "https://www.figma.com/education/",
        icon: "logo-figma",
        color: "#F24E1E",
      },
      {
        name: "Autodesk Education",
        detail: "Access to Autodesk software for eligible students",
        url: "https://www.autodesk.com/education/edu-software/overview",
        icon: "cube",
        color: "#0696D7",
      },
      {
        name: "Sketch for Education",
        detail: "A free year of Sketch on Mac for students 16 and over",
        url: "https://www.sketch.com/education",
        icon: "diamond",
        color: "#F7B500",
      },
      {
        name: "Adobe Creative Cloud for students",
        detail: "Discounted Creative Cloud Pro, including Photoshop and Premiere",
        url: "https://www.adobe.com/creativecloud/buy/students.html",
        icon: "color-palette",
        color: "#FA0F00",
      },
    ],
  },
  {
    title: "Productivity",
    perks: [
      {
        name: "Notion for Education",
        detail: "Notion's Plus plan for students with a school email",
        url: "https://www.notion.com/product/notion-for-education",
        icon: "document-text",
        color: "#37352F",
      },
      {
        name: "Microsoft 365 Education",
        detail: "Word, Excel and PowerPoint free with an eligible school email",
        url: "https://www.microsoft.com/en-us/education/products/office",
        icon: "logo-microsoft",
        color: "#D83B01",
      },
      {
        name: "Zotero",
        detail: "Free reference manager for citations and research papers",
        url: "https://www.zotero.org/",
        icon: "library",
        color: "#CC2936",
      },
      {
        name: "Miro for students",
        detail: "Free whiteboard plan for 2 years, up to 10 team members",
        url: "https://miro.com/education",
        icon: "easel",
        color: "#050038",
      },
      {
        name: "Evernote for students",
        detail: "40% off Evernote Advanced, verified through UNiDAYS",
        url: "https://evernote.com/en-us/unidays",
        icon: "create",
        color: "#00A82D",
      },
    ],
  },
  {
    title: "Entertainment",
    perks: [
      {
        name: "Spotify Premium Student",
        detail: "Discounted Premium for university students",
        url: "https://www.spotify.com/ke-en/student/",
        icon: "musical-notes",
        color: "#1DB954",
      },
      {
        name: "YouTube Premium Student",
        detail: "Discounted ad-free YouTube and YouTube Music",
        url: "https://support.google.com/youtube/answer/9158808",
        icon: "logo-youtube",
        color: "#FF0000",
      },
    ],
  },
  {
    title: "Travel",
    perks: [
      {
        name: "Kenya Airways Kool Flyers' Club",
        detail: "Up to 30% off KQ flights, an extra bag and free date changes",
        url: "https://www.kenya-airways.com/en-ke/plan/travel-services/kool-flyers-club/",
        icon: "airplane",
        color: "#C8102E",
      },
    ],
  },
];

function PerkRow({ perk, first, last }: { perk: Perk; first: boolean; last: boolean }) {
  const { colors, type } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={() => void WebBrowser.openBrowserAsync(perk.url)}
      accessibilityRole="link"
      accessibilityLabel={`${perk.name}. ${perk.detail}`}
      accessibilityHint="Opens the official page"
      style={({ pressed }) => [
        styles.row,
        first && styles.first,
        last && styles.last,
        pressed && { backgroundColor: colors.cellPressed },
      ]}
    >
      <View style={[styles.tile, { backgroundColor: perk.color }]}>
        <Ionicons name={perk.icon} size={18} color="#FFFFFF" />
      </View>
      <View style={[styles.rowBody, !last && styles.separator]}>
        <View style={{ flex: 1 }}>
          <Text style={type.body} numberOfLines={1}>
            {perk.name}
          </Text>
          <Text style={type.footnote} numberOfLines={2}>
            {perk.detail}
          </Text>
        </View>
        <Feather name="arrow-up-right" size={18} color={colors.tertiaryLabel} />
      </View>
    </Pressable>
  );
}

export default function PerksScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <>
      <Stack.Screen options={{ title: "Perks" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.groupedBackground }}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <Text style={styles.intro}>
          Being a student unlocks free and discounted tools. Here are some worth claiming.
        </Text>

        {SECTIONS.map((section) => (
          <View key={section.title}>
            <Text style={styles.sectionHeader} accessibilityRole="header">
              {section.title}
            </Text>
            {section.perks.map((perk, i) => (
              <PerkRow key={perk.name} perk={perk} first={i === 0} last={i === section.perks.length - 1} />
            ))}
          </View>
        ))}

        <Text style={styles.footer}>
          Each offer is run by its company, which sets eligibility and can change the terms. Check
          the official page before applying.
        </Text>
      </ScrollView>
    </>
  );
}

const makeStyles = (colors: Colors, type: TextStyles) => StyleSheet.create({
  intro: {
    ...StyleSheet.flatten(type.subheadline),
    paddingHorizontal: grouped.inset + 4,
    paddingTop: 4,
  },
  sectionHeader: {
    ...StyleSheet.flatten(type.footnote),
    textTransform: "uppercase",
    paddingHorizontal: grouped.inset + 16,
    paddingTop: 24,
    paddingBottom: 6,
  },
  row: {
    marginHorizontal: grouped.inset,
    backgroundColor: colors.cell,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    minHeight: grouped.rowMinHeight + 4,
  },
  first: { borderTopLeftRadius: grouped.radius, borderTopRightRadius: grouped.radius },
  last: { borderBottomLeftRadius: grouped.radius, borderBottomRightRadius: grouped.radius },
  tile: {
    width: 30,
    height: 30,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  rowBody: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    paddingVertical: 10,
    paddingRight: 14,
    gap: 8,
  },
  separator: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  footer: {
    ...StyleSheet.flatten(type.footnote),
    paddingHorizontal: grouped.inset + 16,
    paddingTop: 12,
  },
});
