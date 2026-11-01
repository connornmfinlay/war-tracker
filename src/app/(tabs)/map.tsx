import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { THEATRES } from '@/lib/classify';
import { THREATS } from '@/lib/parsers';
import { useTracker } from '@/lib/store';
import { timeAgo } from '@/lib/time';
import type { Theatre } from '@/lib/types';
import { LiveAlertBanner } from '@/ui/LiveAlertBanner';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

const DAY = 86_400_000;

export default function WarMap() {
  const events = useTracker((s) => s.events);
  const alerts = useTracker((s) => s.alerts);
  const cities = useTracker((s) => s.cities);
  const now = useNow(30_000);

  const counts = useMemo(() => {
    const c: Partial<Record<Theatre, number>> = {};
    for (const e of Object.values(events)) {
      if (e.kind !== 'redalert' && now - e.time < DAY) c[e.theatre] = (c[e.theatre] ?? 0) + 1;
    }
    return c;
  }, [events, now]);

  // One circle per city that had a siren in the last 24h, newest alert wins.
  const sirens = useMemo(() => {
    const seen = new Map<string, { lat: number; lng: number; name: string; time: number; threat: number }>();
    for (const a of alerts) {
      if (a.isDrill || now - a.time > DAY) continue;
      for (const c of a.cities) {
        const info = cities[c];
        if (info && !seen.has(c)) seen.set(c, { ...info, name: info.en, time: a.time, threat: a.threat });
      }
    }
    return [...seen.entries()];
  }, [alerts, cities, now]);

  return (
    <View style={styles.screen}>
      <LiveAlertBanner />
      <MapView
        style={styles.map}
        userInterfaceStyle="dark"
        initialRegion={{ latitude: 30, longitude: 30, latitudeDelta: 60, longitudeDelta: 80 }}
      >
        {THEATRES.filter((t) => t.id !== 'other' && counts[t.id]).map((t) => (
          <Marker
            key={t.id}
            coordinate={{ latitude: t.lat, longitude: t.lng }}
            title={`${t.label}: ${counts[t.id]} reports (24h)`}
            description="Tap to open the feed"
            onCalloutPress={() => router.navigate({ pathname: '/', params: { theatre: t.id } })}
          >
            <View style={[styles.bubble, { borderColor: t.color }]}>
              <Text style={[styles.bubbleText, { color: t.color }]}>{counts[t.id]}</Text>
            </View>
          </Marker>
        ))}
        {sirens.map(([key, s]) => {
          const fresh = now - s.time < 3600_000;
          return (
            <Circle
              key={key}
              center={{ latitude: s.lat, longitude: s.lng }}
              radius={fresh ? 2500 : 1500}
              fillColor={fresh ? 'rgba(255,59,59,0.55)' : 'rgba(255,59,59,0.25)'}
              strokeColor={colors.critical}
              strokeWidth={1}
            />
          );
        })}
        {sirens
          .filter(([, s]) => now - s.time < 3600_000)
          .map(([key, s]) => (
            <Marker
              key={`m-${key}`}
              coordinate={{ latitude: s.lat, longitude: s.lng }}
              pinColor={colors.critical}
              title={s.name}
              description={`${THREATS[s.threat] ?? 'Alert'} · ${timeAgo(s.time, now)}`}
            />
          ))}
      </MapView>
      <View style={styles.legend}>
        <Text style={styles.legendText}>
          Bubbles: reports per region (24h) · Red: Israeli siren locations (24h, bright = last hour)
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  map: { flex: 1 },
  bubble: {
    minWidth: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    backgroundColor: 'rgba(11,13,16,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  bubbleText: { fontWeight: '800', fontSize: 13 },
  legend: { padding: 10, backgroundColor: colors.bg },
  legendText: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
