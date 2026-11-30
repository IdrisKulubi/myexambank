import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { Stack } from "expo-router";
import { colors, grouped, type } from "../theme/ios";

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
    ],
  },
];

function PerkRow({ perk, first, last }: { perk: Perk; first: boolean; last: boolean }) {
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

const styles = StyleSheet.create({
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
