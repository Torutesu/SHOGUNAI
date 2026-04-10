import { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Share,
} from "react-native";
import { colors } from "../../src/lib/theme";
import { getTodayDigest, getDigestHistory } from "../../src/lib/api";

interface Digest {
  id: string;
  date: string;
  summary: string;
  highlights: {
    highlights?: Array<{ category: string; title: string; detail: string }>;
    key_decisions?: string[];
    action_items?: string[];
  } | null;
  agent_activity: Array<{ agent: string; status: string; summary: string }> | null;
  share_token?: string;
}

export default function DigestScreen() {
  const [digest, setDigest] = useState<Digest | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; date: string; summary: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"today" | "history">("today");

  useEffect(() => {
    loadDigest();
  }, []);

  const loadDigest = async () => {
    setLoading(true);
    try {
      const [todayData, historyData] = await Promise.all([
        getTodayDigest(),
        getDigestHistory(),
      ]);
      setDigest(todayData.digest as Digest);
      setHistory(historyData.digests);
    } catch (e) {
      console.error("Digest load failed:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    if (!digest) return;
    try {
      await Share.share({
        message: `My SHOGUN Morning Digest — ${digest.date}\n\n${digest.summary}`,
      });
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === "today" && styles.tabActive]}
          onPress={() => setTab("today")}
        >
          <Text style={[styles.tabText, tab === "today" && styles.tabTextActive]}>
            Today
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === "history" && styles.tabActive]}
          onPress={() => setTab("history")}
        >
          <Text style={[styles.tabText, tab === "history" && styles.tabTextActive]}>
            History
          </Text>
        </TouchableOpacity>
      </View>

      {tab === "today" && digest ? (
        <ScrollView style={styles.scroll} contentContainerStyle={{ padding: 16 }}>
          <Text style={styles.date}>{digest.date}</Text>
          <Text style={styles.summary}>{digest.summary}</Text>

          {digest.highlights?.highlights?.map((h, i) => (
            <View key={i} style={styles.highlightCard}>
              <Text style={styles.highlightCategory}>{h.category.toUpperCase()}</Text>
              <Text style={styles.highlightTitle}>{h.title}</Text>
              <Text style={styles.highlightDetail}>{h.detail}</Text>
            </View>
          ))}

          {digest.highlights?.action_items?.length ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>ACTION ITEMS</Text>
              {digest.highlights.action_items.map((item, i) => (
                <Text key={i} style={styles.actionItem}>
                  • {item}
                </Text>
              ))}
            </View>
          ) : null}

          {digest.agent_activity?.length ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>AGENT ACTIVITY</Text>
              {digest.agent_activity.map((a, i) => (
                <View key={i} style={styles.agentRow}>
                  <Text style={styles.agentName}>{a.agent}</Text>
                  <Text style={styles.agentSummary}>{a.summary || a.status}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
            <Text style={styles.shareBtnText}>SHARE DIGEST</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : tab === "today" ? (
        <View style={[styles.container, styles.center]}>
          <Text style={styles.emptyText}>No digest yet</Text>
          <Text style={styles.emptySubtext}>
            Digests are generated each morning from your Work Memory
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={{ padding: 16 }}>
          {history.map((d) => (
            <View key={d.id} style={styles.historyCard}>
              <Text style={styles.date}>{d.date}</Text>
              <Text style={styles.historySummary}>{d.summary}</Text>
            </View>
          ))}
          {!history.length && (
            <Text style={styles.emptyText}>No past digests</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  center: { justifyContent: "center", alignItems: "center" },
  scroll: { flex: 1 },
  tabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: { flex: 1, paddingVertical: 12, alignItems: "center" },
  tabActive: { borderBottomWidth: 2, borderBottomColor: colors.accent },
  tabText: { color: colors.textSecondary, fontSize: 12, fontWeight: "600", letterSpacing: 1 },
  tabTextActive: { color: colors.accent },
  date: { color: colors.accent, fontSize: 12, fontWeight: "bold", letterSpacing: 2, marginBottom: 8 },
  summary: { color: colors.textPrimary, fontSize: 15, lineHeight: 22, marginBottom: 20 },
  highlightCard: {
    backgroundColor: colors.bgSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 8,
  },
  highlightCategory: { color: colors.accent, fontSize: 10, fontWeight: "bold", letterSpacing: 1 },
  highlightTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: "600", marginTop: 4 },
  highlightDetail: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  section: { marginTop: 20 },
  sectionTitle: { color: colors.accent, fontSize: 11, fontWeight: "bold", letterSpacing: 2, marginBottom: 8 },
  actionItem: { color: colors.textPrimary, fontSize: 13, marginBottom: 4, paddingLeft: 4 },
  agentRow: {
    backgroundColor: colors.bgSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 6,
  },
  agentName: { color: colors.accent, fontSize: 12, fontWeight: "600" },
  agentSummary: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  shareBtn: {
    backgroundColor: colors.accent,
    padding: 14,
    alignItems: "center",
    marginTop: 24,
    marginBottom: 40,
  },
  shareBtnText: { color: colors.bgPrimary, fontWeight: "bold", fontSize: 13, letterSpacing: 2 },
  historyCard: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 12,
  },
  historySummary: { color: colors.textPrimary, fontSize: 13, lineHeight: 18 },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  emptySubtext: { color: colors.textSecondary, fontSize: 12, marginTop: 4, opacity: 0.6, textAlign: "center", paddingHorizontal: 40 },
});
