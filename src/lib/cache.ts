/**
 * Keeps the feed, translations and map layers on disk so a reload or restart shows the last data
 * at once instead of re-downloading (and re-translating) everything. Each slice is its own JSON
 * file, written in the background only when it has changed. Settings stay in AsyncStorage
 * (store.ts); these files are too big for it.
 */
import { File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';

import { MAX_AGE_MS } from './merge';
import { useTracker } from './store';
import type { WarEvent } from './types';

const VERSION = 1;
const SLICES = ['events', 'regional', 'alerts', 'frontline', 'control'] as const;
type Slice = (typeof SLICES)[number];
const FLUSH_MS = 20_000;

const file = (slice: Slice) => new File(Paths.document, `cache-v${VERSION}-${slice}.json`);

async function read(slice: Slice): Promise<unknown> {
  try {
    const f = file(slice);
    return f.exists ? JSON.parse(await f.text()) : undefined;
  } catch {
    return undefined; // A bad or half-written file just means starting fresh.
  }
}

const fresh = (events: Record<string, WarEvent> | undefined, now: number) =>
  Object.fromEntries(Object.entries(events ?? {}).filter(([, e]) => now - e.time <= MAX_AGE_MS));

/** Loads cached data into the store. Anything already fetched this session wins. */
export async function loadCache(): Promise<void> {
  const [events, regional, alerts, frontline, control] = await Promise.all(SLICES.map(read));
  const now = Date.now();
  useTracker.setState((s) => ({
    events: { ...fresh(events as Record<string, WarEvent>, now), ...s.events },
    regional: { ...fresh(regional as Record<string, WarEvent>, now), ...s.regional },
    alerts: s.alerts.length ? s.alerts : ((alerts as typeof s.alerts) ?? []),
    frontline: s.frontline ?? (frontline as typeof s.frontline) ?? null,
    control: { ...((control as typeof s.control) ?? {}), ...s.control },
  }));
  for (const slice of SLICES) written.set(slice, useTracker.getState()[slice]);
}

const written = new Map<Slice, unknown>();
let flushing = false;

/** Writes each slice whose object has changed since it was last written. */
export async function flushCache(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    const state = useTracker.getState();
    for (const slice of SLICES) {
      const value = state[slice];
      if (written.get(slice) === value) continue;
      try {
        const f = file(slice);
        if (!f.exists) f.create();
        await f.write(JSON.stringify(value));
        written.set(slice, value);
      } catch {
        // Disk full or similar; try again next time.
      }
    }
  } finally {
    flushing = false;
  }
}

/** Flushes every 20 s and whenever the app goes to the background. Returns a stop function. */
export function startCacheWriter(): () => void {
  const timer = setInterval(flushCache, FLUSH_MS);
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') flushCache();
  });
  return () => {
    clearInterval(timer);
    sub.remove();
  };
}
