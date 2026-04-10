import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { colors } from "../../src/lib/theme";
import { supabase } from "../../src/lib/supabase";
import { useState, useEffect } from "react";

export default function SettingsScreen() {
  const [email, setEmail] = useState<string>("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) setEmail(user.email);
    });
  }, []);

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await supabase.auth.signOut();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ACCOUNT</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Email</Text>
            <Text style={styles.value}>{email}</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ABOUT</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Version</Text>
            <Text style={styles.value}>0.1.0</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Platform</Text>
            <Text style={styles.value}>Query-only (capture runs on Mac)</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
          <Text style={styles.signOutText}>SIGN OUT</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>SHOGUN — Your work doesn't stop.</Text>
        <Text style={styles.footerText}>syogun.com</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary, padding: 16 },
  section: { marginBottom: 24 },
  sectionTitle: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 2,
    marginBottom: 8,
  },
  card: {
    backgroundColor: colors.bgTertiary,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  label: { color: colors.textPrimary, fontSize: 13 },
  value: { color: colors.textSecondary, fontSize: 13 },
  signOutBtn: {
    borderWidth: 1,
    borderColor: colors.error,
    padding: 14,
    alignItems: "center",
  },
  signOutText: {
    color: colors.error,
    fontWeight: "bold",
    fontSize: 12,
    letterSpacing: 1,
  },
  footer: { alignItems: "center", marginTop: 40 },
  footerText: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
});
