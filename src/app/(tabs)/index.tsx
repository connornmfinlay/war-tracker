import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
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

import { THEATRES } from '@/lib/classify';
import { refreshAll } from '@/lib/poller';
import { useTracker } from '@/lib/store';
import { timeAgo } from '@/lib/time';
import type { Theatre, WarEvent } from '@/lib/types';
import { EventCard } from '@/ui/EventCard';
import { LiveAlertBanner } from '@/ui/LiveAlertBanner';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

type TheatreFilter = Theatre | 'all';

export default function LiveFeed() {
  const params = useLocalSearchParams<{ theatre?: Theatre }>();
  const navigation = useNavigation();
  const events = useTracker((s) => s.events);
  const status = useTracker((s) => s.status);
  const saving = useTracker((s) => s.cellular && s.dataSaver);
  const now = useNow();
  const [theatre, setTheatre] = useState<TheatreFilter>(params.theatre ?? 'all');
  const [majorOnly, setMajorOnly] = useState(false);
  const [hideAlerts, setHideAlerts] = useState(false);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // The map links here with ?theatre=…; apply it whenever it changes.
  const [lastParam, setLastParam] = useState(params.theatre);
  if (params.theatre !== lastParam) {
    setLastParam(params.theatre);
    if (params.theatre) setTheatre(params.theatre);
  }

  const lastFetch = useMemo(
    () =>
      Math.max(
        0,
        ...Object.values(status)
          .filter((s) => s.ok)
          .map((s) => s.lastFetch),
      ),
    [status],
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.live}>
          <View style={[styles.dot, { backgroundColor: lastFetch ? colors.ok : colors.muted }]} />
          <Text style={styles.liveText}>
            {lastFetch ? `updated ${timeAgo(lastFetch, now)}` : 'connecting…'}
            {saving ? ' · data saver' : ''}
          </Text>
        </View>
      ),
    });
  }, [navigation, lastFetch, now, saving]);

  const counts = useMemo(() => {
    const c: Partial<Record<TheatreFilter, number>> = { all: 0 };
    for (const e of Object.values(events)) {
      c.all = (c.all ?? 0) + 1;
      c[e.theatre] = (c[e.theatre] ?? 0) + 1;
    }
    return c;
  }, [events]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(events)
      .filter(
        (e) =>
          (theatre === 'all' || e.theatre === theatre) &&
          (!majorOnly || e.severity !== 'normal') &&
          (!hideAlerts || e.kind !== 'redalert') &&
          (!q || `${e.title} ${e.summary ?? ''} ${e.sourceName}`.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.time - a.time);
  }, [events, theatre, majorOnly, hideAlerts, query]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: WarEvent }) => <EventCard event={item} now={now} />,
    [now],
  );

  return (
    <View style={styles.screen}>
      <LiveAlertBanner />
      <View style={styles.controls}>
        <TextInput
          style={styles.search}
          placeholder="Search events, places, sources…"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          clearButtonMode="while-editing"
          autoCorrect={false}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip
            label={`All ${counts.all ?? 0}`}
            active={theatre === 'all'}
            onPress={() => setTheatre('all')}
          />
          {THEATRES.map((t) => (
            <Chip
              key={t.id}
              label={`${t.label} ${counts[t.id] ?? 0}`}
              color={t.color}
              active={theatre === t.id}
              onPress={() => setTheatre(t.id)}
            />
          ))}
        </ScrollView>
        <View style={styles.chips}>
          <Chip
            label="Major only"
            active={majorOnly}
            onPress={() => setMajorOnly((v) => !v)}
            color={colors.high}
          />
          <Chip label="Hide sirens" active={hideAlerts} onPress={() => setHideAlerts((v) => !v)} />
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
        initialNumToRender={12}
        windowSize={9}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {Object.keys(status).length ? 'No events match these filters.' : 'Fetching live sources…'}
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
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { color: colors.muted, fontSize: 12 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
});
