import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { colors } from "../lib/theme";
import { supabase } from "../lib/supabase";

export default function AuthScreen() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError("");
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setError("Check your email to confirm your account.");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.inner}>
        <Text style={styles.title}>SHOGUN</Text>
        <Text style={styles.subtitle}>
          {mode === "signin" ? "Sign in to your account" : "Create your account"}
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.textSecondary}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.textSecondary}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? "..." : mode === "signin" ? "SIGN IN" : "CREATE ACCOUNT"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError("");
          }}
        >
          <Text style={styles.switchText}>
            {mode === "signin"
              ? "Don't have an account? Sign up"
              : "Already have an account? Sign in"}
          </Text>
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>7-day free trial · No credit card required</Text>
          <Text style={styles.footerText}>BYOK — Bring your own API key</Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  inner: { flex: 1, justifyContent: "center", paddingHorizontal: 32 },
  title: {
    color: colors.accent,
    fontSize: 36,
    fontWeight: "bold",
    textAlign: "center",
    letterSpacing: 8,
    marginBottom: 4,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
    marginBottom: 32,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    padding: 14,
    fontSize: 14,
    marginBottom: 10,
  },
  error: { color: colors.error, fontSize: 12, marginBottom: 10, paddingLeft: 2 },
  button: {
    backgroundColor: colors.accent,
    padding: 14,
    alignItems: "center",
    marginTop: 6,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: {
    color: colors.bgPrimary,
    fontWeight: "bold",
    fontSize: 14,
    letterSpacing: 2,
  },
  switchText: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
    marginTop: 16,
  },
  footer: { marginTop: 40, alignItems: "center" },
  footerText: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
});
