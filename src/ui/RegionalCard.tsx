import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LANG_NAMES } from '@/lib/sources';
import { timeAgo } from '@/lib/time';
import { translatedPageUrl } from '@/lib/translate';
import type { WarEvent } from '@/lib/types';

import { colors } from './theme';

const RTL = new Set(['iw', 'ar', 'fa']);

function RegionalCardImpl({ event, now }: { event: WarEvent; now: number }) {
  const [original, setOriginal] = useState(false);
  const edge = event.severity === 'high' || event.severity === 'critical' ? colors.high : colors.border;
  const translated = event.originalTitle != null;
  const rtl = RTL.has(event.lang ?? '') && (original || !translated);
  const title = original ? (event.originalTitle ?? event.title) : event.title;
  const summary = original ? event.originalSummary : event.summary;
  return (
    <Pressable
      onPress={() => event.url && WebBrowser.openBrowserAsync(translatedPageUrl(event.url))}
      style={({ pressed }) => [styles.card, { borderLeftColor: edge }, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.meta}>
        <Text style={styles.country}>{event.country}</Text>
        <Text style={styles.source} numberOfLines={1}>
          {event.sourceName}
        </Text>
        <Text style={styles.time}>{timeAgo(event.time, now)}</Text>
      </View>
      <Text style={[styles.title, rtl && styles.rtl]}>{title}</Text>
      {summary ? (
        <Text style={[styles.summary, rtl && styles.rtl]} numberOfLines={original ? 6 : 3}>
          {summary}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {translated ? (
          <Pressable onPress={() => setOriginal((v) => !v)} hitSlop={8} style={styles.action}>
            <Ionicons name="language-outline" size={13} color={colors.accent} />
            <Text style={styles.actionText}>
              {original ? 'Show English' : `Original ${LANG_NAMES[event.lang ?? ''] ?? ''}`}
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.muted}>{LANG_NAMES[event.lang ?? ''] ?? ''} · translation pending</Text>
        )}
        {event.place && event.lat != null ? (
          <Pressable
            onPress={() => router.navigate({ pathname: '/map', params: { focus: event.id } })}
            hitSlop={8}
            style={styles.action}
          >
            <Ionicons name="location" size={13} color={colors.accent} />
            <Text style={styles.actionText}>{event.place}</Text>
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }} />
        {event.url ? (
          <Pressable onPress={() => WebBrowser.openBrowserAsync(event.url!)} hitSlop={8} style={styles.action}>
            <Text style={styles.muted}>Original page</Text>
            <Ionicons name="open-outline" size={13} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

export const RegionalCard = memo(RegionalCardImpl);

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
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  country: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: colors.cardHigh,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  source: { color: colors.muted, fontSize: 12, flex: 1 },
  time: { color: colors.muted, fontSize: 12 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  summary: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  actionText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 12 },
});
