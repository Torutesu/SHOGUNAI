import { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { colors } from "../../src/lib/theme";
import { getAgents, getAgentRuns, triggerAgent } from "../../src/lib/api";

interface Agent {
  id: string;
  name: string;
  description: string;
  schedule: string | null;
  tools: string[];
  enabled: boolean;
}

interface AgentRun {
  id: string;
  agent_id: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  output_summary: string | null;
  agents: { name: string };
}

export default function AgentsScreen() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"agents" | "runs">("agents");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [agentData, runData] = await Promise.all([getAgents(), getAgentRuns()]);
      setAgents(agentData.agents);
      setRuns(runData.runs);
    } catch (e) {
      console.error("Load agents failed:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleTrigger = async (agent: Agent) => {
    Alert.alert("Run Agent", `Trigger "${agent.name}" now?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Run",
        onPress: async () => {
          try {
            await triggerAgent(agent.id);
            Alert.alert("Agent Started", `"${agent.name}" is now running.`);
            loadData();
          } catch (e) {
            Alert.alert("Error", String(e));
          }
        },
      },
    ]);
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const statusColor = (status: string) => {
    if (status === "completed") return "#4CAF50";
    if (status === "running") return colors.accent;
    if (status === "failed") return colors.error;
    return colors.textSecondary;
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
          style={[styles.tab, tab === "agents" && styles.tabActive]}
          onPress={() => setTab("agents")}
        >
          <Text style={[styles.tabText, tab === "agents" && styles.tabTextActive]}>
            Agents
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === "runs" && styles.tabActive]}
          onPress={() => setTab("runs")}
        >
          <Text style={[styles.tabText, tab === "runs" && styles.tabTextActive]}>
            Activity
          </Text>
        </TouchableOpacity>
      </View>

      {tab === "agents" ? (
        <FlatList
          data={agents}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16 }}
          renderItem={({ item }) => (
            <View style={styles.agentCard}>
              <View style={styles.agentHeader}>
                <Text style={styles.agentName}>{item.name}</Text>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: item.enabled ? colors.accent : colors.textSecondary },
                  ]}
                />
              </View>
              {item.description ? (
                <Text style={styles.agentDesc}>{item.description}</Text>
              ) : null}
              {item.schedule && (
                <Text style={styles.schedule}>Schedule: {item.schedule}</Text>
              )}
              <View style={styles.toolsRow}>
                {item.tools.map((t) => (
                  <View key={t} style={styles.toolBadge}>
                    <Text style={styles.toolText}>{t}</Text>
                  </View>
                ))}
              </View>
              <TouchableOpacity
                style={styles.runBtn}
                onPress={() => handleTrigger(item)}
              >
                <Text style={styles.runBtnText}>RUN NOW</Text>
              </TouchableOpacity>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>No agents configured</Text>
              <Text style={styles.emptySubtext}>
                Create agents from the desktop app
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={runs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16 }}
          renderItem={({ item }) => (
            <View style={styles.runCard}>
              <View style={styles.runHeader}>
                <Text style={styles.runAgentName}>{item.agents?.name || "Unknown"}</Text>
                <Text style={[styles.runStatus, { color: statusColor(item.status) }]}>
                  {item.status.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.runTime}>{formatTime(item.started_at)}</Text>
              {item.output_summary && (
                <Text style={styles.runSummary}>{item.output_summary}</Text>
              )}
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>No agent runs yet</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  center: { justifyContent: "center", alignItems: "center", paddingTop: 60 },
  tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { flex: 1, paddingVertical: 12, alignItems: "center" },
  tabActive: { borderBottomWidth: 2, borderBottomColor: colors.accent },
  tabText: { color: colors.textSecondary, fontSize: 12, fontWeight: "600", letterSpacing: 1 },
  tabTextActive: { color: colors.accent },
  agentCard: {
    backgroundColor: colors.bgSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 10,
  },
  agentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  agentName: { color: colors.accent, fontSize: 14, fontWeight: "bold" },
  statusDot: { width: 8, height: 8 },
  agentDesc: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  schedule: { color: colors.textSecondary, fontSize: 11, marginTop: 6 },
  toolsRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  toolBadge: { borderWidth: 1, borderColor: colors.border, paddingHorizontal: 8, paddingVertical: 2 },
  toolText: { color: colors.textSecondary, fontSize: 10 },
  runBtn: { backgroundColor: colors.accent, padding: 8, alignItems: "center", marginTop: 10 },
  runBtnText: { color: colors.bgPrimary, fontWeight: "bold", fontSize: 11, letterSpacing: 1 },
  runCard: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 12,
  },
  runHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  runAgentName: { color: colors.textPrimary, fontSize: 13, fontWeight: "600" },
  runStatus: { fontSize: 10, fontWeight: "bold", letterSpacing: 1 },
  runTime: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  runSummary: { color: colors.textSecondary, fontSize: 12, marginTop: 6, lineHeight: 17 },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  emptySubtext: { color: colors.textSecondary, fontSize: 12, marginTop: 4, opacity: 0.6 },
});
