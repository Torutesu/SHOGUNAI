import { useState, useCallback } from "react";
import {
  View,
  TextInput,
  FlatList,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { colors } from "../../src/lib/theme";
import { searchCaptures } from "../../src/lib/api";

interface Capture {
  id: number;
  app_name: string;
  window_title: string;
  content: string;
  captured_at: string;
  similarity?: number;
}

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Capture[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Capture | null>(null);

  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const data = await searchCaptures(q);
      setResults(data.results);
    } catch (e) {
      console.error("Search failed:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (diff < 60) return `${diff}m ago`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  if (selected) {
    return (
      <View style={styles.container}>
        <TouchableOpacity onPress={() => setSelected(null)} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.detailHeader}>
          <Text style={styles.appName}>{selected.app_name}</Text>
          <Text style={styles.time}>{formatTime(selected.captured_at)}</Text>
        </View>
        {selected.window_title ? (
          <Text style={styles.windowTitle}>{selected.window_title}</Text>
        ) : null}
        <View style={styles.contentBox}>
          <Text style={styles.contentText} selectable>
            {selected.content}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.searchBox}>
        <TextInput
          style={styles.input}
          placeholder="Search your memory..."
          placeholderTextColor={colors.textSecondary}
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            handleSearch(t);
          }}
          autoCapitalize="none"
          returnKeyType="search"
        />
      </View>

      {loading && <ActivityIndicator color={colors.accent} style={{ marginTop: 20 }} />}

      <FlatList
        data={results}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.resultItem}
            onPress={() => setSelected(item)}
          >
            <View style={styles.resultHeader}>
              <Text style={styles.appName}>{item.app_name}</Text>
              <Text style={styles.time}>{formatTime(item.captured_at)}</Text>
            </View>
            {item.window_title ? (
              <Text style={styles.windowTitle} numberOfLines={1}>
                {item.window_title}
              </Text>
            ) : null}
            <Text style={styles.preview} numberOfLines={2}>
              {item.content}
            </Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {query ? "No results" : "Search your Work Memory"}
              </Text>
              <Text style={styles.emptySubtext}>
                {query ? "Try different keywords" : "Everything from your Mac, searchable here"}
              </Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPrimary },
  searchBox: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  input: {
    backgroundColor: colors.bgSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    padding: 12,
    fontSize: 14,
  },
  resultItem: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resultHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  appName: { color: colors.accent, fontSize: 12, fontWeight: "600" },
  windowTitle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  time: { color: colors.textSecondary, fontSize: 11 },
  preview: { color: colors.textPrimary, fontSize: 13, marginTop: 6, lineHeight: 18 },
  empty: { alignItems: "center", marginTop: 60 },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  emptySubtext: { color: colors.textSecondary, fontSize: 12, marginTop: 4, opacity: 0.6 },
  backBtn: { padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  backText: { color: colors.textSecondary, fontSize: 12 },
  detailHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 16,
    paddingBottom: 4,
  },
  contentBox: {
    margin: 16,
    padding: 16,
    backgroundColor: colors.bgSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  contentText: { color: colors.textPrimary, fontSize: 13, lineHeight: 20 },
});
