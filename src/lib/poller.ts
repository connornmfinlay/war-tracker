import * as Haptics from 'expo-haptics';

import { fetchActiveAlerts, fetchAlertHistory, fetchCities, fetchSource } from './fetcher';
import { redAlertToEvent } from './parsers';
import { allSources, useTracker } from './store';
import type { RedAlert, SourceDef } from './types';

const ALERT_HISTORY_SEC = 60;
/** Alerts younger than this count as "live" and buzz the phone. */
export const LIVE_ALERT_MS = 120_000;

const lastAttempt = new Map<string, number>();
const inflight = new Set<string>();

async function once(key: string, everySec: number, now: number, job: () => Promise<void>) {
  if (inflight.has(key) || now - (lastAttempt.get(key) ?? 0) < everySec * 1000) return;
  lastAttempt.set(key, now);
  inflight.add(key);
  try {
    await job();
  } finally {
    inflight.delete(key);
  }
}

function ingestAlerts(alerts: RedAlert[]) {
  const store = useTracker.getState();
  const fresh = store.addAlerts(alerts);
  store.ingest('redalert', alerts.map((a) => redAlertToEvent(a, store.cities)));
  const live = fresh.some((a) => !a.isDrill && Date.now() - a.time < LIVE_ALERT_MS);
  if (live) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

function pollRedAlerts(src: SourceDef, now: number) {
  const store = useTracker.getState();
  if (!Object.keys(store.cities).length) {
    once('cities', 600, now, async () => {
      try {
        const cities = await fetchCities();
        store.setCities(cities);
        // Re-render alerts already in the feed with English names and coordinates.
        useTracker.setState((s) => {
          const events = { ...s.events };
          for (const a of s.alerts) {
            const e = redAlertToEvent(a, cities);
            if (events[e.id]) events[e.id] = e;
          }
          return { events };
        });
      } catch {
        // English names are a nicety; alerts still show in Hebrew without them.
      }
    });
  }
  const run = (fetcher: () => Promise<RedAlert[]>) => async () => {
    try {
      ingestAlerts(await fetcher());
    } catch (e) {
      useTracker.getState().fail(src.id, (e as Error).message);
    }
  };
  once('redalert-active', src.intervalSec, now, run(fetchActiveAlerts));
  once('redalert-history', ALERT_HISTORY_SEC, now, run(fetchAlertHistory));
}

function pollSource(src: SourceDef, now: number) {
  if (src.kind === 'redalert') return pollRedAlerts(src, now);
  once(src.id, src.intervalSec, now, async () => {
    try {
      useTracker.getState().ingest(src.id, await fetchSource(src));
    } catch (e) {
      useTracker.getState().fail(src.id, (e as Error).message);
    }
  });
}

/** Polls every enabled source that is due. Call it on a timer. */
export function tick(now = Date.now()) {
  const { custom, disabled } = useTracker.getState();
  for (const src of allSources(custom)) {
    if (!disabled.includes(src.id)) pollSource(src, now);
  }
}

/** Forces every source to refetch now. Resolves when all requests have settled. */
export async function refreshAll(): Promise<void> {
  for (const key of lastAttempt.keys()) if (key !== 'cities') lastAttempt.delete(key);
  tick();
  const start = Date.now();
  while (inflight.size && Date.now() - start < 25_000) {
    await new Promise((r) => setTimeout(r, 250));
  }
}
