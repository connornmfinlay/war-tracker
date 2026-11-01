import { XMLParser } from 'fast-xml-parser';

import { isWarRelated, severityOf, theatreOf } from './classify';
import { categoryOf, locate } from './geo';
import type { CityInfo, RedAlert, SourceDef, WarEvent } from './types';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
  hellip: '…',
  mdash: '—',
  ndash: '–',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|blockquote|li)>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function text(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return text(o['#text'] ?? o.href ?? '');
  }
  return '';
}

function atomLink(v: unknown): string {
  if (Array.isArray(v)) {
    const alt = v.find((l) => !l?.rel || l.rel === 'alternate') ?? v[0];
    return text(alt);
  }
  return text(v);
}

function build(
  source: SourceDef,
  key: string,
  title: string,
  summary: string,
  url: string | undefined,
  time: number,
): WarEvent | null {
  const t = title.trim();
  if (!t) return null;
  const body = `${t}\n${summary}`;
  if (source.filter && !isWarRelated(body)) return null;
  const place = locate(t, summary);
  const theatre = theatreOf(body);
  return {
    id: `${source.id}:${key || url || t}`,
    sourceId: source.id,
    sourceName: source.name,
    kind: source.kind,
    title: t,
    summary: summary && summary !== t ? summary : undefined,
    url,
    time: Number.isFinite(time) ? time : Date.now(),
    theatre: theatre !== 'other' ? theatre : (place?.theatre ?? source.theatre ?? 'other'),
    severity: severityOf(body),
    category: categoryOf(body),
    ...(place && { lat: place.lat, lng: place.lng, place: place.name, precision: place.precision }),
  };
}

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  isArray: (name) => name === 'item' || name === 'entry',
});

/** Parses RSS 2.0, RSS 1.0 (RDF) and Atom feeds. */
export function parseFeed(body: string, source: SourceDef): WarEvent[] {
  const doc = xml.parse(body);
  const items: Record<string, unknown>[] =
    doc?.rss?.channel?.item ?? doc?.['rdf:RDF']?.item ?? doc?.feed?.entry ?? [];
  const out: WarEvent[] = [];
  for (const it of items) {
    const url = atomLink(it.link) || undefined;
    const date = text(it.pubDate ?? it['dc:date'] ?? it.published ?? it.updated);
    const summary = stripHtml(text(it.description ?? it.summary ?? it.content)).slice(0, 400);
    const ev = build(
      source,
      text(it.guid ?? it.id),
      stripHtml(text(it.title)),
      summary,
      url,
      Date.parse(date),
    );
    if (ev) out.push(ev);
  }
  return out;
}

/**
 * Replaces an item's text with its English translation and re-runs the English-only
 * classifiers (region, severity, type, location) on it.
 */
export function applyTranslation(e: WarEvent, source: SourceDef, title: string, summary: string): WarEvent {
  const t = title.trim() || e.title;
  const s = summary.trim();
  const body = `${t}\n${s}`;
  const place = locate(t, s);
  const theatre = theatreOf(body);
  return {
    ...e,
    title: t,
    summary: s || undefined,
    originalTitle: e.title,
    originalSummary: e.summary,
    lang: source.lang,
    country: source.country,
    theatre: theatre === 'other' ? (place?.theatre ?? 'mideast') : theatre,
    severity: severityOf(body),
    category: categoryOf(body),
    lat: place?.lat,
    lng: place?.lng,
    place: place?.name,
    precision: place?.precision,
  };
}

/**
 * Splits a social post into a headline and the rest. Posts often open with a short line like
 * "#Germany" or "Joint IDF announcement:", so lines are added until the headline says something.
 */
export function headline(text: string): { title: string; summary: string } {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const weak = (s: string) => s.length < 25 || /:\s*$/.test(s) || /^(#\S+\s*)+$/.test(s);
  let n = 1;
  while (n < lines.length && weak(lines.slice(0, n).join(' '))) n++;
  const head = lines.slice(0, n).join(' ');
  const title = head.length > 220 ? `${head.slice(0, 217)}…` : head;
  const summary = (head.length > 220 ? lines.join('\n') : lines.slice(n).join('\n')).slice(0, 600);
  return { title, summary };
}

interface BlueskyFeed {
  feed?: {
    reason?: unknown;
    post?: {
      uri?: string;
      author?: { handle?: string; displayName?: string };
      record?: { text?: string; createdAt?: string };
    };
  }[];
}

/** Parses a Bluesky `app.bsky.feed.getAuthorFeed` response, skipping reposts. */
export function parseBluesky(body: string, source: SourceDef): WarEvent[] {
  let data: BlueskyFeed;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(body.slice(0, 120) || 'Bad Bluesky response');
  }
  if (!Array.isArray(data.feed)) throw new Error('Bad Bluesky response');
  const out: WarEvent[] = [];
  for (const item of data.feed) {
    const post = item.post;
    if (item.reason || !post?.uri || !post.record?.text) continue;
    const rkey = post.uri.split('/').pop();
    const handle = post.author?.handle ?? source.target;
    const { title, summary } = headline(post.record.text);
    const ev = build(
      source,
      rkey ?? post.uri,
      title,
      summary,
      `https://bsky.app/profile/${handle}/post/${rkey}`,
      Date.parse(post.record.createdAt ?? ''),
    );
    if (ev) out.push(ev);
  }
  return out;
}

/** Parses the public web preview of a Telegram channel (https://t.me/s/<channel>). */
export function parseTelegram(html: string, source: SourceDef): WarEvent[] {
  const out: WarEvent[] = [];
  for (const chunk of html.split('tgme_widget_message_wrap').slice(1)) {
    const post = chunk.match(/data-post="([^"]+)"/)?.[1];
    if (!post) continue;
    const time = Date.parse(chunk.match(/<time datetime="([^"]+)"/)?.[1] ?? '');
    const raw = chunk.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!raw) continue;
    const { title, summary } = headline(stripHtml(raw));
    const ev = build(source, post, title, summary, `https://t.me/${post}`, time);
    if (ev) out.push(ev);
  }
  return out;
}

interface GdeltArticle {
  url?: string;
  title?: string;
  seendate?: string;
  domain?: string;
}

/** Parses a GDELT DOC 2.0 `artlist` JSON response. */
export function parseGdelt(body: string, source: SourceDef): WarEvent[] {
  let data: { articles?: GdeltArticle[] };
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(body.slice(0, 120) || 'Bad GDELT response');
  }
  const out: WarEvent[] = [];
  for (const a of data.articles ?? []) {
    // seendate looks like 20261101T190000Z
    const m = a.seendate?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    const time = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
    const ev = build(source, a.url ?? '', a.title ?? '', a.domain ?? '', a.url, time);
    if (ev) {
      ev.sourceName = a.domain ? `${a.domain} via GDELT` : source.name;
      out.push(ev);
    }
  }
  return out;
}

interface RawAlert {
  notificationId?: string;
  time?: number;
  threat?: number;
  isDrill?: boolean;
  cities?: string[];
}

/** Parses Tzeva Adom `/notifications` (flat list) or `/alerts-history` (grouped) JSON. */
export function parseRedAlerts(json: unknown): RedAlert[] {
  if (!Array.isArray(json)) return [];
  const out: RedAlert[] = [];
  const add = (a: RawAlert, id: string) => {
    if (!a.cities?.length || typeof a.time !== 'number') return;
    out.push({
      id,
      time: a.time * 1000,
      threat: a.threat ?? 0,
      isDrill: !!a.isDrill,
      cities: a.cities,
    });
  };
  for (const entry of json) {
    if (Array.isArray(entry?.alerts)) {
      entry.alerts.forEach((a: RawAlert, i: number) => add(a, `${entry.id}-${i}`));
    } else {
      add(entry, String(entry?.notificationId ?? `${entry?.time}-${entry?.cities?.join(',')}`));
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

export const THREATS: Record<number, string> = {
  0: 'Rocket & missile fire',
  1: 'Hazardous materials',
  2: 'Terrorist infiltration',
  3: 'Earthquake',
  4: 'Tsunami',
  5: 'Hostile aircraft intrusion',
  6: 'Radiological event',
  7: 'Non-conventional missile',
  8: 'Alert',
};

export function redAlertToEvent(a: RedAlert, cities: Record<string, CityInfo>): WarEvent {
  const names = a.cities.map((c) => cities[c]?.en ?? c);
  const first = cities[a.cities[0]];
  const shown = names.slice(0, 6).join(', ') + (names.length > 6 ? ` +${names.length - 6} more` : '');
  return {
    id: `redalert:${a.id}`,
    sourceId: 'redalert',
    sourceName: 'Tzeva Adom',
    kind: 'redalert',
    title: `${a.isDrill ? 'DRILL – ' : ''}${THREATS[a.threat] ?? 'Alert'}: ${shown}`,
    url: 'https://www.tzevaadom.co.il/en/',
    time: a.time,
    theatre: 'mideast',
    severity: a.isDrill ? 'normal' : 'critical',
    lat: first?.lat,
    lng: first?.lng,
    place: first?.en,
    precision: first ? 2 : undefined,
    category: 'siren',
  };
}

/** Compacts tzevaadom's cities.json ({cities: {he: {en, lat, lng, countdown}}}). */
export function parseCities(json: unknown): Record<string, CityInfo> {
  const src = (json as { cities?: Record<string, Partial<CityInfo>> })?.cities ?? {};
  const out: Record<string, CityInfo> = {};
  for (const [he, c] of Object.entries(src)) {
    if (typeof c.lat === 'number' && typeof c.lng === 'number') {
      out[he] = { en: c.en || he, lat: c.lat, lng: c.lng, countdown: c.countdown };
    }
  }
  return out;
}
