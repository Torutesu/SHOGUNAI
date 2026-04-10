import { Tabs } from "expo-router";
import { colors } from "../../src/lib/theme";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.bgPrimary,
          borderTopColor: colors.border,
          borderTopWidth: 1,
        },
        headerStyle: { backgroundColor: colors.bgPrimary },
        headerTintColor: colors.accent,
        headerTitleStyle: {
          fontWeight: "bold",
          letterSpacing: 3,
          fontSize: 14,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "SEARCH",
          tabBarLabel: "Search",
        }}
      />
      <Tabs.Screen
        name="digest"
        options={{
          title: "DIGEST",
          tabBarLabel: "Digest",
        }}
      />
      <Tabs.Screen
        name="agents"
        options={{
          title: "AGENTS",
          tabBarLabel: "Agents",
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "SETTINGS",
          tabBarLabel: "Settings",
        }}
      />
    </Tabs>
  );
}
