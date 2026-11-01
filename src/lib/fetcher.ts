import { parseCities, parseFeed, parseGdelt, parseRedAlerts, parseTelegram } from './parsers';
import type { CityInfo, RedAlert, SourceDef, WarEvent } from './types';

const TIMEOUT_MS = 20_000;
const TZEVA_ADOM = 'https://api.tzevaadom.co.il';

async function get(url: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'Cache-Control': 'no-cache', Accept: '*/*' },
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

export async function fetchSource(source: SourceDef): Promise<WarEvent[]> {
  switch (source.kind) {
    case 'rss':
      return parseFeed(await get(source.target), source);
    case 'telegram':
      return parseTelegram(await get(`https://t.me/s/${source.target}`), source);
    case 'gdelt':
      return parseGdelt(await get(gdeltUrl(source.target)), source);
    default:
      return [];
  }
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
