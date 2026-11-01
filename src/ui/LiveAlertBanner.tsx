import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { THREATS } from '@/lib/parsers';
import { LIVE_ALERT_MS } from '@/lib/poller';
import { useTracker } from '@/lib/store';

import { colors } from './theme';
import { useNow } from './useNow';

/** Red banner shown on every tab while an Israeli red alert is live. */
export function LiveAlertBanner() {
  const alerts = useTracker((s) => s.alerts);
  const cities = useTracker((s) => s.cities);
  const now = useNow(1000);
  const live = useMemo(
    () => alerts.filter((a) => !a.isDrill && now - a.time < LIVE_ALERT_MS),
    [alerts, now],
  );
  if (!live.length) return null;
  const places = [...new Set(live.flatMap((a) => a.cities))].map((c) => cities[c]?.en ?? c);
  const threats = [...new Set(live.map((a) => THREATS[a.threat] ?? 'Alert'))].join(' · ');
  return (
    <Pressable style={styles.banner} onPress={() => router.navigate('/alerts')}>
      <Text style={styles.head}>🚨 RED ALERT · {threats}</Text>
      <Text style={styles.body} numberOfLines={2}>
        {places.slice(0, 12).join(', ')}
        {places.length > 12 ? ` +${places.length - 12} more` : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: colors.critical, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  head: { color: '#fff', fontWeight: '800', fontSize: 14 },
  body: { color: '#fff', fontSize: 13 },
});
