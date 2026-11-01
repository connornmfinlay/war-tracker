import type { SourceDef } from './types';

const rss = (id: string, name: string, target: string, filter = true): SourceDef => ({
  id, name, kind: 'rss', target, filter, intervalSec: 120,
});
const tg = (channel: string, name: string): SourceDef => ({
  id: `tg-${channel.toLowerCase()}`, name, kind: 'telegram', target: channel, filter: false,
  intervalSec: 60,
});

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

export function makeCustomSource(kind: 'rss' | 'telegram', input: string): SourceDef | null {
  const value = input.trim();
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
