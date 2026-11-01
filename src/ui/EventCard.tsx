import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { THEATRE_BY_ID } from '@/lib/classify';
import { timeAgo } from '@/lib/time';
import type { SourceKind, WarEvent } from '@/lib/types';

import { colors } from './theme';

const KIND_ICON: Record<SourceKind, keyof typeof Ionicons.glyphMap> = {
  rss: 'newspaper-outline',
  telegram: 'paper-plane-outline',
  bluesky: 'at-outline',
  gdelt: 'globe-outline',
  redalert: 'warning',
  frontline: 'map-outline',
};

interface Props {
  event: WarEvent;
  now: number;
}

function EventCardImpl({ event, now }: Props) {
  const theatre = THEATRE_BY_ID[event.theatre];
  const edge =
    event.severity === 'critical' ? colors.critical : event.severity === 'high' ? colors.high : colors.border;
  const also = event.alsoReportedBy?.length ?? 0;
  return (
    <Pressable
      onPress={() => event.url && WebBrowser.openBrowserAsync(event.url)}
      style={({ pressed }) => [styles.card, { borderLeftColor: edge }, pressed && styles.pressed]}
    >
      <View style={styles.meta}>
        <Ionicons
          name={KIND_ICON[event.kind]}
          size={13}
          color={event.kind === 'redalert' ? colors.critical : colors.muted}
        />
        <Text style={styles.source} numberOfLines={1}>
          {event.sourceName}
        </Text>
        <Text style={styles.time}>{timeAgo(event.time, now)}</Text>
      </View>
      <Text style={[styles.title, event.severity === 'critical' && { color: colors.critical }]}>
        {event.title}
      </Text>
      {event.summary ? (
        <Text style={styles.summary} numberOfLines={3}>
          {event.summary}
        </Text>
      ) : null}
      <View style={styles.tags}>
        <View style={[styles.tag, { borderColor: theatre.color }]}>
          <Text style={[styles.tagText, { color: theatre.color }]}>{theatre.label}</Text>
        </View>
        {event.place && event.lat != null ? (
          <Pressable
            hitSlop={8}
            onPress={() => router.navigate({ pathname: '/map', params: { focus: event.id } })}
            style={styles.place}
          >
            <Ionicons name="location" size={12} color={colors.accent} />
            <Text style={styles.placeText}>{event.place}</Text>
          </Pressable>
        ) : null}
        {also > 0 ? (
          <Text style={styles.also} numberOfLines={1}>
            +{also} source{also > 1 ? 's' : ''}: {event.alsoReportedBy!.join(', ')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export const EventCard = memo(EventCardImpl);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 10,
    borderLeftWidth: 3,
    padding: 12,
    marginHorizontal: 12,
    marginVertical: 5,
    gap: 6,
  },
  pressed: { opacity: 0.7 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  source: { color: colors.muted, fontSize: 12, flex: 1 },
  time: { color: colors.muted, fontSize: 12 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  summary: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  tagText: { fontSize: 11, fontWeight: '600' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  placeText: { color: colors.accent, fontSize: 11, fontWeight: '600' },
  also: { color: colors.accent, fontSize: 11, flex: 1 },
});
