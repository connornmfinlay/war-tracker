import * as Haptics from 'expo-haptics';

import {
  fetchActiveAlerts,
  fetchAlertHistory,
  fetchCities,
  fetchControl,
  fetchFrontLine,
  fetchRegional,
  fetchSource,
} from './fetcher';
import { redAlertToEvent } from './parsers';
import { CONFLICT_MAPS, CONTROL_FORMAT } from './control';
import { CONTROL_SOURCE, REGIONAL_SOURCES } from './sources';
import { WAR_BY_ID } from './wars';
import { allSources, isOn, useTracker } from './store';
import type { RedAlert, SourceDef } from './types';

const ALERT_HISTORY_SEC = 60;
/** Alerts younger than this count as "live" and buzz the phone. */
export const LIVE_ALERT_MS = 120_000;

/** On mobile data (with the saver on) feeds poll this many times less often; live sirens don't slow down. */
export const SAVER_FACTOR = 3;
/** The big map layers (DeepState ~150 KB, Wikipedia up to ~1 MB) slow down more. */
const SAVER_FACTOR_MAPS = 4;

export function savingData(): boolean {
  const { cellular, dataSaver } = useTracker.getState();
  return cellular && dataSaver;
}
const slow = (sec: number, factor = SAVER_FACTOR) => (savingData() ? sec * factor : sec);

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
  store.ingest(
    'redalert',
    alerts.map((a) => redAlertToEvent(a, store.cities)),
  );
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
  once('redalert-history', slow(ALERT_HISTORY_SEC), now, run(fetchAlertHistory));
}

function pollSource(src: SourceDef, now: number) {
  if (src.kind === 'redalert') return pollRedAlerts(src, now);
  once(src.id, slow(src.intervalSec), now, async () => {
    try {
      useTracker.getState().ingest(src.id, await fetchSource(src));
    } catch (e) {
      useTracker.getState().fail(src.id, (e as Error).message);
    }
  });
}

function pollRegional(src: SourceDef, now: number) {
  once(src.id, slow(src.intervalSec), now, async () => {
    try {
      const translated = (id: string) => !!useTracker.getState().regional[id]?.originalTitle;
      const { items, error } = await fetchRegional(src, translated);
      useTracker.getState().ingestRegional(src.id, items, error);
    } catch (e) {
      useTracker.getState().fail(src.id, (e as Error).message);
    }
  });
}

const FRONTLINE_SEC = 1800;
const CONTROL_CHECK_SEC = 60;

/** The map layers the watched war needs. "All wars" downloads none and shows what's cached. */
function watchedLayers(): { control: string[]; deepstate: boolean } {
  const watch = useTracker.getState().watchWar;
  if (watch === 'all') return { control: [], deepstate: false };
  const war = WAR_BY_ID[watch];
  return { control: war.control, deepstate: !!war.deepstate };
}

/**
 * Refreshes the watched war's stale Wikipedia control maps, one at a time and a few seconds
 * apart to go easy on Wikipedia.
 */
async function refreshControl() {
  const maxAge = slow(CONTROL_SOURCE.intervalSec, SAVER_FACTOR_MAPS) * 1000;
  const wanted = watchedLayers().control;
  let done = 0;
  let error: string | undefined;
  for (const m of CONFLICT_MAPS.filter((c) => wanted.includes(c.id))) {
    const layer = useTracker.getState().control[m.id];
    // Layers cached in an older format (e.g. every town, before cities/front lines) are refetched.
    if (layer && layer.format === CONTROL_FORMAT && Date.now() - layer.fetched < maxAge) continue;
    if (done++) await new Promise((r) => setTimeout(r, 3000));
    try {
      const points = await fetchControl(m);
      useTracker.getState().setControl({ id: m.id, fetched: Date.now(), format: CONTROL_FORMAT, points });
    } catch (e) {
      error = `${m.name}: ${(e as Error).message}`;
    }
  }
  if (!done) return;
  const count = Object.keys(useTracker.getState().control).length;
  useTracker.setState((s) => ({
    status: { ...s.status, wikimaps: { ok: !error, lastFetch: Date.now(), count, error } },
  }));
}

/** Polls every enabled source that is due. Call it on a timer. */
export function tick(now = Date.now()) {
  const { custom, disabled, enabled, wantFrontline } = useTracker.getState();
  for (const src of allSources(custom)) {
    if (isOn(src, disabled, enabled)) pollSource(src, now);
  }
  for (const src of REGIONAL_SOURCES) {
    if (isOn(src, disabled, enabled)) pollRegional(src, now);
  }
  // Map layers only download for the war being watched (a new key, so switching war is immediate).
  const layers = watchedLayers();
  if (wantFrontline && layers.control.length && !disabled.includes('wikimaps')) {
    once(`control:${layers.control.join(',')}`, CONTROL_CHECK_SEC, now, refreshControl);
  }
  if (wantFrontline && layers.deepstate && !disabled.includes('deepstate')) {
    once('frontline', slow(FRONTLINE_SEC, SAVER_FACTOR_MAPS), now, async () => {
      const cached = useTracker.getState().frontline;
      if (cached && Date.now() - cached.fetched < slow(FRONTLINE_SEC, SAVER_FACTOR_MAPS) * 1000) return;
      try {
        useTracker.getState().setFrontLine(await fetchFrontLine());
      } catch (e) {
        useTracker.getState().fail('deepstate', (e as Error).message);
      }
    });
  }
}

/** Forces every source to refetch now. Resolves when all requests have settled. */
export async function refreshAll(): Promise<void> {
  for (const key of lastAttempt.keys())
    if (key !== 'cities' && key !== 'frontline' && !key.startsWith('control')) lastAttempt.delete(key);
  tick();
  const start = Date.now();
  while (inflight.size && Date.now() - start < 25_000) {
    await new Promise((r) => setTimeout(r, 250));
  }
}
