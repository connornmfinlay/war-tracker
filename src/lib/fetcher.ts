import { type ConflictMap, type ControlPoint, keyPoints, moduleUrl, parseControlModule } from './control';
import { DEEPSTATE_URL, type FrontLine, parseDeepState } from './frontline';
import {
  applyTranslation,
  parseBluesky,
  parseCities,
  parseFeed,
  parseGdelt,
  parseRedAlerts,
  parseTelegram,
} from './parsers';
import { translateLines } from './translate';
import type { CityInfo, RedAlert, SourceDef, WarEvent } from './types';

const TIMEOUT_MS = 20_000;
const TZEVA_ADOM = 'https://api.tzevaadom.co.il';

async function get(url: string, headers: Record<string, string> = {}): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'Cache-Control': 'no-cache', Accept: '*/*', ...headers },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('Timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function gdeltUrl(query: string): string {
  const q = encodeURIComponent(query);
  return `https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=artlist&format=json&maxrecords=75&sort=datedesc&timespan=1d`;
}

export function blueskyUrl(handle: string): string {
  const q = new URLSearchParams({ actor: handle, limit: '30', filter: 'posts_no_replies' });
  return `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?${q}`;
}

/** Where a source is fetched from. */
function sourceUrl(source: SourceDef): string | null {
  switch (source.kind) {
    case 'rss':
      return source.target;
    case 'telegram':
      return `https://t.me/s/${source.target}`;
    case 'bluesky':
      return blueskyUrl(source.target);
    case 'gdelt':
      return gdeltUrl(source.target);
    default:
      return null;
  }
}

function parseSource(source: SourceDef, body: string): WarEvent[] {
  switch (source.kind) {
    case 'rss':
      return parseFeed(body, source);
    case 'telegram':
      return parseTelegram(body, source);
    case 'bluesky':
      return parseBluesky(body, source);
    case 'gdelt':
      return parseGdelt(body, source);
    default:
      return [];
  }
}

export async function fetchSource(source: SourceDef): Promise<WarEvent[]> {
  const url = sourceUrl(source);
  return url ? parseSource(source, await get(url)) : [];
}

export async function fetchActiveAlerts(): Promise<RedAlert[]> {
  return parseRedAlerts(JSON.parse(await get(`${TZEVA_ADOM}/notifications`)));
}

export async function fetchAlertHistory(): Promise<RedAlert[]> {
  return parseRedAlerts(JSON.parse(await get(`${TZEVA_ADOM}/alerts-history`)));
}

export async function fetchCities(): Promise<Record<string, CityInfo>> {
  return parseCities(JSON.parse(await get('https://www.tzevaadom.co.il/static/cities.json')));
}

export async function fetchFrontLine(): Promise<FrontLine> {
  return parseDeepState(JSON.parse(await get(DEEPSTATE_URL)));
}

/** Newest items per regional feed that get translated each poll. */
const REGIONAL_PER_FETCH = 25;
const SUMMARY_CHARS = 200;

/**
 * Fetches a local-language feed and translates the items not translated before. If the
 * translator is unavailable the items come back in the original language (no `originalTitle`)
 * along with the error, and are retried on the next poll.
 */
export async function fetchRegional(
  source: SourceDef,
  translated: (id: string) => boolean,
): Promise<{ items: WarEvent[]; error?: string }> {
  const url = sourceUrl(source);
  if (!url) return { items: [] };
  const items = parseSource(source, await get(url))
    .sort((a, b) => b.time - a.time)
    .slice(0, REGIONAL_PER_FETCH)
    .filter((e) => !translated(e.id))
    .map((e) => untranslated(e, source));
  if (!items.length || !source.lang) return { items };
  const lines = items.flatMap((e) => [e.title, (e.summary ?? '').slice(0, SUMMARY_CHARS)]);
  try {
    const en = await translateLines(lines, source.lang);
    return {
      items: items.map((e, i) =>
        en[2 * i] != null ? applyTranslation(e, source, en[2 * i]!, en[2 * i + 1] ?? '') : e,
      ),
    };
  } catch (e) {
    return { items, error: (e as Error).message };
  }
}

function untranslated(e: WarEvent, source: SourceDef): WarEvent {
  return {
    ...e,
    lang: source.lang,
    country: source.country,
    theatre: e.theatre === 'other' ? 'mideast' : e.theatre,
  };
}

/** Wikimedia asks API clients to identify themselves. */
const WIKI_HEADERS = {
  'User-Agent': 'WarTracker/1.0 (personal conflict-tracker app)',
  'Api-User-Agent': 'WarTracker/1.0',
};

export async function fetchControl(m: ConflictMap): Promise<ControlPoint[]> {
  const points = parseControlModule(await get(moduleUrl(m), WIKI_HEADERS));
  if (!points.length) throw new Error('No towns found in the Wikipedia module');
  return keyPoints(points, m.allied);
}
