import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { isWarRelated } from '@/lib/classify';
import { refreshAll } from '@/lib/poller';
import { REGIONAL_SOURCES } from '@/lib/sources';
import { isOn, useTracker } from '@/lib/store';
import { translationPausedFor } from '@/lib/translate';
import type { WarEvent } from '@/lib/types';
import { LiveAlertBanner } from '@/ui/LiveAlertBanner';
import { RegionalCard } from '@/ui/RegionalCard';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

const COUNTRIES = [...new Set(REGIONAL_SOURCES.map((s) => s.country!))];

export default function Regional() {
  const items = useTracker((s) => s.regional);
  const status = useTracker((s) => s.status);
  const disabled = useTracker((s) => s.disabled);
  const enabledIds = useTracker((s) => s.enabled);
  const now = useNow();
  const [country, setCountry] = useState<string>('all');
  const [warOnly, setWarOnly] = useState(true);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const enabled = REGIONAL_SOURCES.filter((s) => isOn(s, disabled, enabledIds));
  const pending = enabled.filter((s) => !status[s.id]).length;
  const failed = enabled.filter((s) => status[s.id] && !status[s.id].ok).length;

  // The war filter only understands English, so untranslated items only show under "All news".
  const { war, untranslated } = useMemo(() => {
    const m = new Set<string>();
    let n = 0;
    for (const e of Object.values(items)) {
      if (e.originalTitle == null) n++;
      else if (isWarRelated(`${e.title}\n${e.summary ?? ''}`)) m.add(e.id);
    }
    return { war: m, untranslated: n };
  }, [items]);
  const paused = translationPausedFor(now);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const e of Object.values(items)) {
      if (warOnly && !war.has(e.id)) continue;
      c.all++;
      c[e.country ?? ''] = (c[e.country ?? ''] ?? 0) + 1;
    }
    return c;
  }, [items, war, warOnly]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(items)
      .filter(
        (e) =>
          (country === 'all' || e.country === country) &&
          (!warOnly || war.has(e.id)) &&
          (!q ||
            `${e.title} ${e.summary ?? ''} ${e.originalTitle ?? ''} ${e.sourceName}`
              .toLowerCase()
              .includes(q)),
      )
      .sort((a, b) => b.time - a.time);
  }, [items, country, warOnly, war, query]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: WarEvent }) => <RegionalCard event={item} now={now} />,
    [now],
  );

  return (
    <View style={styles.screen}>
      <LiveAlertBanner />
      <View style={styles.controls}>
        <TextInput
          style={styles.search}
          placeholder="Search English or original text…"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          clearButtonMode="while-editing"
          autoCorrect={false}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip
            label={`All ${counts.all ?? 0}`}
            active={country === 'all'}
            onPress={() => setCountry('all')}
          />
          {COUNTRIES.map((c) => (
            <Chip
              key={c}
              label={`${c} ${counts[c] ?? 0}`}
              active={country === c}
              onPress={() => setCountry(c)}
            />
          ))}
        </ScrollView>
        <View style={[styles.chips, { alignItems: 'center' }]}>
          <Chip
            label={warOnly ? 'War & security only' : 'All news'}
            active={warOnly}
            color={colors.high}
            onPress={() => setWarOnly((v) => !v)}
          />
          <Text style={styles.note} numberOfLines={1}>
            {paused
              ? `Translator busy, retrying in ${Math.ceil(paused / 60_000)}m · ${untranslated} waiting`
              : pending
                ? `Translating ${enabled.length - pending}/${enabled.length} outlets…`
                : `Machine-translated · ${enabled.length - failed}/${enabled.length} outlets`}
          </Text>
        </View>
      </View>
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
        initialNumToRender={10}
        windowSize={9}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {pending ? 'Fetching and translating…' : 'Nothing matches these filters.'}
          </Text>
        }
      />
    </View>
  );
}

function Chip(props: { label: string; active: boolean; onPress: () => void; color?: string }) {
  const c = props.color ?? colors.accent;
  return (
    <Pressable
      onPress={props.onPress}
      style={[
        styles.chip,
        { borderColor: props.active ? c : colors.border },
        props.active && { backgroundColor: `${c}22` },
      ]}
    >
      <Text style={[styles.chipText, { color: props.active ? c : colors.muted }]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  controls: { paddingTop: 6, gap: 8, paddingBottom: 4 },
  search: {
    marginHorizontal: 12,
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  chips: { flexDirection: 'row', gap: 6, paddingHorizontal: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 11, flex: 1 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
});
