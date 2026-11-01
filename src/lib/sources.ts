import type { SourceDef, Theatre } from './types';

const rss = (id: string, name: string, target: string, filter = true): SourceDef => ({
  id, name, kind: 'rss', target, filter, intervalSec: 120,
});
const tg = (channel: string, name: string, extra: Partial<SourceDef> = {}): SourceDef => ({
  id: `tg-${channel.toLowerCase()}`, name, kind: 'telegram', target: channel, filter: false,
  intervalSec: 60, ...extra,
});
/** A Bluesky account, read through the public AppView API (no key). */
const bsky = (handle: string, name: string, extra: Partial<SourceDef> = {}): SourceDef => ({
  id: `bsky-${handle.toLowerCase()}`, name, kind: 'bluesky', target: handle, filter: false,
  intervalSec: 180, ...extra,
});
const general = { filter: true, intervalSec: 120 } as const;
/** Extra channels are checked every 2 min (the core OSINT channels above stay at 1 min). */
const extra = { intervalSec: 120 } as const;
const about = (theatre: Theatre) => ({ theatre });
/** State media and partisan channels: listed, but off until switched on in Sources. */
const partisan = (note: string) => ({ optIn: true, note });

/** Built-in sources. All are free and need no API key. */
export const DEFAULT_SOURCES: SourceDef[] = [
  {
    id: 'redalert', name: 'Tzeva Adom (Israel red alerts)', kind: 'redalert',
    target: 'https://api.tzevaadom.co.il', filter: false, intervalSec: 5,
  },
  tg('warmonitors', 'War Monitor'),
  tg('ClashReport', 'Clash Report'),
  tg('osintdefender', 'OSINTdefender'),
  tg('idfofficial', 'IDF'),
  tg('kyivindependent_official', 'Kyiv Independent (Telegram)'),
  // More Telegram OSINT (many X accounts cross-post here; X itself can't be read for free).
  tg('LiveUAmap', 'Liveuamap', extra),
  tg('Middle_East_Spectator', 'Middle East Spectator', extra),
  tg('AJENews_Official', 'Al Jazeera English (Telegram)', general),
  tg('GeoPWatch', 'GeoPolitics Watch', general),
  tg('DDGeopolitics', 'DD Geopolitics', general),
  tg('AfricaIntel', 'Africa Intel', { ...general, ...about('africa') }),
  tg('PressTV', 'PressTV', { ...general, ...partisan('Iranian state media') }),
  tg('Tasnimnews_EN', 'Tasnim', { ...general, ...partisan('Iranian state-aligned (IRGC)') }),
  tg('QudsNen', 'Quds News Network', { ...extra, ...partisan('Pro-Palestinian') }),
  tg('thecradlemedia', 'The Cradle', { ...general, ...partisan('Pro-"Axis of Resistance"') }),
  tg('intelslava', 'Intel Slava', { ...general, ...partisan('Pro-Russian') }),
  // Bluesky accounts that are active (most X-era OSINT accounts there have gone quiet).
  bsky('thestudyofwar.bsky.social', 'Institute for the Study of War'),
  bsky('criticalthreats.bsky.social', 'Critical Threats (Iran, Middle East)', about('mideast')),
  bsky('noelreports.com', 'NOELREPORTS'),
  bsky('wartranslated.bsky.social', 'WarTranslated', about('ukraine')),
  bsky('osintradar.bsky.social', 'OSINTRadar', general),
  bsky('frontiermyanmar.bsky.social', 'Frontier Myanmar', about('asia')),
  bsky('mizzimadailynews.substack.com', 'Mizzima (Myanmar)', about('asia')),
  bsky('crisisgroup.org', 'Crisis Group'),
  bsky('thediplomat.com', 'The Diplomat (Asia)', general),
  bsky('reuters.com', 'Reuters (Bluesky)', general),
  bsky('apnews.com', 'AP (Bluesky)', general),
  bsky('aljazeera.com', 'Al Jazeera (Bluesky)', general),
  {
    id: 'gdelt', name: 'GDELT global news', kind: 'gdelt',
    target: '(airstrike OR "air strike" OR missile OR shelling OR "drone strike" OR artillery OR ' +
      '"rocket fire" OR "killed in attack") sourcelang:english',
    filter: false, intervalSec: 300,
  },
  rss('bbc', 'BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'),
  rss('aljazeera', 'Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'),
  rss('guardian', 'The Guardian World', 'https://www.theguardian.com/world/rss'),
  rss('toi', 'Times of Israel', 'https://www.timesofisrael.com/feed/'),
  rss('kyivind', 'Kyiv Independent', 'https://kyivindependent.com/news-archive/rss/', false),
  rss('dw', 'DW World', 'https://rss.dw.com/rdf/rss-en-world'),
  rss('france24', 'France 24', 'https://www.france24.com/en/rss'),
  rss('npr', 'NPR World', 'https://feeds.npr.org/1004/rss.xml'),
  rss(
    'unnews', 'UN News – Peace & Security',
    'https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml', false,
  ),
];

const regional = (id: string, name: string, target: string, lang: string, country: string): SourceDef => ({
  id: `reg-${id}`, name, kind: 'rss', target, filter: false, intervalSec: 300, lang, country,
});

/** Local-language Middle East outlets, translated to English for the Regional tab. */
export const REGIONAL_SOURCES: SourceDef[] = [
  regional('ynet', 'Ynet', 'https://www.ynet.co.il/Integration/StoryRss2.xml', 'iw', 'Israel'),
  regional('maariv', 'Maariv', 'https://www.maariv.co.il/Rss/RssChadashot', 'iw', 'Israel'),
  regional('haaretz-he', 'Haaretz (Hebrew)', 'https://www.haaretz.co.il/srv/htz---all-articles', 'iw', 'Israel'),
  regional('annahar', 'An-Nahar', 'https://www.annahar.com/rss', 'ar', 'Lebanon'),
  regional('bbc-fa', 'BBC Persian', 'https://feeds.bbci.co.uk/persian/rss.xml', 'fa', 'Iran'),
  regional('iranintl', 'Iran International (opposition)', 'https://www.iranintl.com/fa/feed', 'fa', 'Iran'),
  regional('irna', 'IRNA (Iranian state)', 'https://www.irna.ir/rss', 'fa', 'Iran'),
  regional('aawsat', 'Asharq Al-Awsat (Saudi)', 'https://aawsat.com/feed', 'ar', 'Gulf'),
  regional('skynewsarabia', 'Sky News Arabia (UAE)', 'https://www.skynewsarabia.com/rss', 'ar', 'Gulf'),
  regional('aj-ar', 'Al Jazeera Arabic (Qatar)',
    'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9',
    'ar', 'Gulf'),
  regional('bbc-ar', 'BBC Arabic', 'https://feeds.bbci.co.uk/arabic/rss.xml', 'ar', 'Pan-Arab'),
  regional('alquds', 'Al-Quds Al-Arabi', 'https://www.alquds.co.uk/feed/', 'ar', 'Pan-Arab'),
  regional('aa-tr', 'Anadolu Agency', 'https://www.aa.com.tr/tr/rss/default?cat=guncel', 'tr', 'Turkey'),
  regional('trt', 'TRT Haber', 'https://www.trthaber.com/sondakika.rss', 'tr', 'Turkey'),
  {
    ...tg('ThanlwinTimes', 'Thanlwin Times (Myanmar)'),
    id: 'reg-thanlwintimes', intervalSec: 300, lang: 'my', country: 'Myanmar', theatre: 'asia',
  },
];

/** Map layer, listed on the Sources tab so it can be switched off. Polled by poller.ts. */
export const FRONTLINE_SOURCE: SourceDef = {
  id: 'deepstate', name: 'DeepStateMap front lines (Ukraine)', kind: 'frontline',
  target: 'https://deepstatemap.live', filter: false, intervalSec: 1800,
};

/** Town-control layer from Wikipedia's "<war> detailed map" modules. Polled by poller.ts. */
export const CONTROL_SOURCE: SourceDef = {
  id: 'wikimaps', name: 'Wikipedia conflict maps (town control, 10 wars)', kind: 'frontline',
  target: 'https://en.wikipedia.org', filter: false, intervalSec: 6 * 3600,
};

export const LANG_NAMES: Record<string, string> = {
  iw: 'Hebrew', ar: 'Arabic', fa: 'Persian', tr: 'Turkish', my: 'Burmese',
};

export function makeCustomSource(kind: 'rss' | 'telegram' | 'bluesky', input: string): SourceDef | null {
  const value = input.trim();
  if (kind === 'bluesky') {
    // "@name.bsky.social", "name.bsky.social", a custom domain, or a bsky.app profile link.
    const handle = value
      .replace(/^https?:\/\/bsky\.app\/profile\//i, '')
      .replace(/^@/, '')
      .split(/[/?]/)[0]
      .toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(handle)) return null;
    return { ...bsky(handle, `@${handle}`), custom: true };
  }
  if (kind === 'telegram') {
    const channel = value.replace(/^@/, '').replace(/^https?:\/\/t\.me\/(s\/)?/i, '').split(/[/?]/)[0];
    if (!/^[A-Za-z0-9_]{4,}$/.test(channel)) return null;
    return { ...tg(channel, `@${channel}`), custom: true };
  }
  if (!/^https?:\/\/\S+$/i.test(value)) return null;
  let host = value;
  try {
    host = new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
  return { ...rss(`rss-${value}`, host, value), custom: true };
}
