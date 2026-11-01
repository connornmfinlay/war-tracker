import { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { THREATS } from '@/lib/parsers';
import { LIVE_ALERT_MS } from '@/lib/poller';
import { useTracker } from '@/lib/store';
import { clockTime, timeAgo } from '@/lib/time';
import type { RedAlert } from '@/lib/types';
import { LiveAlertBanner } from '@/ui/LiveAlertBanner';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

export default function Alerts() {
  const alerts = useTracker((s) => s.alerts);
  const cities = useTracker((s) => s.cities);
  const status = useTracker((s) => s.status.redalert);
  const disabled = useTracker((s) => s.disabled.includes('redalert'));
  const now = useNow(5000);

  const last24h = useMemo(() => alerts.filter((a) => now - a.time < 86_400_000), [alerts, now]);
  const cityCount24h = useMemo(() => new Set(last24h.flatMap((a) => a.cities)).size, [last24h]);

  const renderItem = ({ item }: { item: RedAlert }) => {
    const live = !item.isDrill && now - item.time < LIVE_ALERT_MS;
    const names = item.cities.map((c) => cities[c]?.en ?? c);
    const countdown = cities[item.cities[0]]?.countdown;
    return (
      <View style={[styles.row, live && styles.rowLive]}>
        <View style={styles.rowHead}>
          <Text style={[styles.threat, live && { color: '#fff' }]}>
            {item.isDrill ? 'DRILL · ' : ''}
            {THREATS[item.threat] ?? 'Alert'}
          </Text>
          <Text style={[styles.when, live && { color: '#fff' }]}>
            {clockTime(item.time)} · {timeAgo(item.time, now)}
          </Text>
        </View>
        <Text style={[styles.cities, live && { color: '#fff' }]}>{names.join(', ')}</Text>
        {countdown != null ? (
          <Text style={[styles.sub, live && { color: '#fff' }]}>Time to shelter: {countdown}s</Text>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <LiveAlertBanner />
      <View style={styles.stats}>
        <Stat label="Alerts (24h)" value={String(last24h.length)} />
        <Stat label="Places (24h)" value={String(cityCount24h)} />
        <Stat
          label="Feed"
          value={disabled ? 'Off' : status?.ok === false ? 'Error' : status ? 'Live' : '…'}
          color={disabled ? colors.muted : status?.ok === false ? colors.critical : colors.ok}
        />
      </View>
      {status?.ok === false ? <Text style={styles.error}>Tzeva Adom: {status.error}</Text> : null}
      <FlatList
        data={alerts}
        keyExtractor={(a) => a.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {disabled ? 'Red alerts are switched off in Sources.' : 'No recent alerts.'}
          </Text>
        }
      />
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  stats: { flexDirection: 'row', gap: 8, padding: 12 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 10 },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 12 },
  row: {
    backgroundColor: colors.card,
    marginHorizontal: 12,
    marginVertical: 4,
    borderRadius: 10,
    padding: 12,
    gap: 4,
    borderLeftWidth: 3,
    borderLeftColor: colors.critical,
  },
  rowLive: { backgroundColor: colors.critical },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between' },
  threat: { color: colors.critical, fontWeight: '700', fontSize: 13 },
  when: { color: colors.muted, fontSize: 12 },
  cities: { color: colors.text, fontSize: 14 },
  sub: { color: colors.muted, fontSize: 12 },
  error: { color: colors.critical, marginHorizontal: 12, marginBottom: 6, fontSize: 12 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40 },
});
