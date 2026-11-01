import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { refreshAll } from '@/lib/poller';
import { makeCustomSource } from '@/lib/sources';
import { allSources, useTracker } from '@/lib/store';
import { timeAgo } from '@/lib/time';
import type { SourceDef } from '@/lib/types';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

const KIND_LABEL: Record<SourceDef['kind'], string> = {
  redalert: 'Sirens',
  telegram: 'Telegram',
  gdelt: 'News index',
  rss: 'RSS',
};

export default function Sources() {
  const custom = useTracker((s) => s.custom);
  const disabled = useTracker((s) => s.disabled);
  const status = useTracker((s) => s.status);
  const toggle = useTracker((s) => s.toggle);
  const addCustom = useTracker((s) => s.addCustom);
  const removeCustom = useTracker((s) => s.removeCustom);
  const sources = useMemo(() => allSources(custom), [custom]);
  const now = useNow();
  const [kind, setKind] = useState<'telegram' | 'rss'>('telegram');
  const [input, setInput] = useState('');

  const add = () => {
    const src = makeCustomSource(kind, input);
    if (!src) {
      Alert.alert(
        'Not recognised',
        kind === 'telegram' ? 'Enter a public channel name, e.g. @channelname or t.me/channelname.' : 'Enter a full feed URL starting with https://',
      );
      return;
    }
    if (!addCustom(src)) {
      Alert.alert('Already added', `${src.name} is already a source.`);
      return;
    }
    setInput('');
    refreshAll();
  };

  const renderItem = ({ item }: { item: SourceDef }) => {
    const st = status[item.id];
    const on = !disabled.includes(item.id);
    const line = !on
      ? 'Off'
      : !st
        ? 'Waiting…'
        : st.ok
          ? `✓ ${st.count} items · ${timeAgo(st.lastFetch, now)}`
          : `✗ ${st.error ?? 'Failed'} · ${timeAgo(st.lastFetch, now)}`;
    return (
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.kind}>
            {KIND_LABEL[item.kind]} · every {item.intervalSec}s{item.filter ? ' · war-filtered' : ''}
          </Text>
          <Text style={[styles.status, { color: !on ? colors.muted : st && !st.ok ? colors.critical : colors.ok }]}>
            {line}
          </Text>
        </View>
        {item.custom ? (
          <Pressable onPress={() => removeCustom(item.id)} hitSlop={10}>
            <Ionicons name="trash-outline" size={20} color={colors.muted} />
          </Pressable>
        ) : null}
        <Switch value={on} onValueChange={() => toggle(item.id)} />
      </View>
    );
  };

  return (
    <FlatList
      style={styles.screen}
      data={sources}
      keyExtractor={(s) => s.id}
      renderItem={renderItem}
      contentContainerStyle={{ paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.add}>
          <Text style={styles.heading}>Add a source</Text>
          <View style={styles.seg}>
            {(['telegram', 'rss'] as const).map((k) => (
              <Pressable key={k} onPress={() => setKind(k)} style={[styles.segBtn, kind === k && styles.segOn]}>
                <Text style={[styles.segText, kind === k && { color: colors.text }]}>
                  {k === 'telegram' ? 'Telegram channel' : 'RSS / Atom feed'}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.addRow}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={kind === 'telegram' ? '@channelname' : 'https://example.com/feed.xml'}
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={add}
            />
            <Pressable style={styles.addBtn} onPress={add}>
              <Text style={styles.addText}>Add</Text>
            </Pressable>
          </View>
          <Text style={styles.heading}>Sources</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  add: { padding: 12, gap: 10 },
  heading: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  seg: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 8, padding: 3 },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 6, alignItems: 'center' },
  segOn: { backgroundColor: colors.cardHigh },
  segText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  addRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  addBtn: { backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 16, justifyContent: 'center' },
  addText: { color: '#fff', fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    marginHorizontal: 12,
    marginVertical: 4,
    borderRadius: 10,
    padding: 12,
  },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  kind: { color: colors.muted, fontSize: 12 },
  status: { fontSize: 12 },
});
