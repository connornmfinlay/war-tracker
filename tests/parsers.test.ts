import { isWarRelated, severityOf, theatreOf } from '@/lib/classify';
import { mergeEvents, storyKey } from '@/lib/merge';
import {
  parseCities,
  parseFeed,
  parseGdelt,
  parseRedAlerts,
  parseTelegram,
  redAlertToEvent,
  stripHtml,
} from '@/lib/parsers';
import { makeCustomSource } from '@/lib/sources';
import type { SourceDef, WarEvent } from '@/lib/types';

const src = (over: Partial<SourceDef> = {}): SourceDef => ({
  id: 'test', name: 'Test', kind: 'rss', target: '', filter: true, intervalSec: 60, ...over,
});
const NOW = Date.parse('2026-11-01T20:00:00Z');

describe('classify', () => {
  it('detects war-related text', () => {
    expect(isWarRelated('Russian drones hit Kharkiv overnight')).toBe(true);
    expect(isWarRelated('Central bank holds interest rates')).toBe(false);
  });
  it('picks the theatre with the most mentions', () => {
    expect(theatreOf('IDF strikes Hezbollah targets in southern Lebanon')).toBe('mideast');
    expect(theatreOf('Ukraine says Russia launched 80 drones at Kyiv')).toBe('ukraine');
    expect(theatreOf('Houthis claim attack on ship in the Red Sea, says UKMTO')).toBe('redsea');
    expect(theatreOf('RSF shells El Fasher in Darfur')).toBe('sudan');
    expect(theatreOf('Storm hits coast')).toBe('other');
  });
  it('flags strikes as high severity', () => {
    expect(severityOf('Missile barrage on Haifa')).toBe('high');
    expect(severityOf('Talks resume in Geneva')).toBe('normal');
  });
});

describe('parseFeed', () => {
  it('parses RSS 2.0 and filters non-war items', () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <item><title><![CDATA[Israel intercepts missile from Yemen]]></title><link>https://x.test/1</link>
        <description>&lt;p&gt;Sirens sounded in Tel Aviv&lt;/p&gt;</description>
        <pubDate>Sun, 01 Nov 2026 19:00:00 GMT</pubDate><guid>g1</guid></item>
      <item><title>Football results</title><link>https://x.test/2</link></item>
    </channel></rss>`;
    const out = parseFeed(xml, src());
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: 'test:g1',
      title: 'Israel intercepts missile from Yemen',
      summary: 'Sirens sounded in Tel Aviv',
      url: 'https://x.test/1',
      time: Date.parse('2026-11-01T19:00:00Z'),
      theatre: 'mideast',
      severity: 'high',
    });
  });

  it('parses RDF and Atom feeds', () => {
    const rdf = `<rdf:RDF xmlns:rdf="r" xmlns:dc="d"><item><title>Shelling in Kherson</title>
      <link>https://x.test/r</link><dc:date>2026-11-01T18:00:00Z</dc:date></item></rdf:RDF>`;
    expect(parseFeed(rdf, src())[0]).toMatchObject({ url: 'https://x.test/r', theatre: 'ukraine' });

    const atom = `<feed><entry><title>Army clashes with rebels</title><id>a1</id>
      <link rel="alternate" href="https://x.test/a"/><updated>2026-11-01T17:00:00Z</updated></entry></feed>`;
    expect(parseFeed(atom, src())[0]).toMatchObject({ id: 'test:a1', url: 'https://x.test/a' });
  });
});

describe('parseTelegram', () => {
  it('extracts posts from the t.me/s preview', () => {
    const html = `
      <div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="chan/41">
        <div class="tgme_widget_message_text js-message_text" dir="auto"><i class="emoji"><b>⚡</b></i>Explosions reported in Odesa<br/><br/>More details soon &amp; updates</div>
        <time datetime="2026-11-01T19:04:34+00:00" class="time">19:04</time></div></div>
      <div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="chan/42">
        <div class="tgme_widget_message_photo"></div><time datetime="2026-11-01T19:05:00+00:00"></time></div></div>`;
    const out = parseTelegram(html, src({ kind: 'telegram', filter: false }));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: 'test:chan/41',
      title: '⚡Explosions reported in Odesa',
      summary: 'More details soon & updates',
      url: 'https://t.me/chan/41',
      time: Date.parse('2026-11-01T19:04:34Z'),
      theatre: 'ukraine',
      severity: 'high',
    });
  });
});

it('parseTelegram extends a too-short first line into the headline', () => {
  const html = `<div class="tgme_widget_message_wrap"><div data-post="c/1">
    <div class="tgme_widget_message_text">#Germany<br/>Army reservists called up after drone sightings<br/>Details</div>
    <time datetime="2026-11-01T19:00:00+00:00"></time></div></div>`;
  const [e] = parseTelegram(html, src({ filter: false }));
  expect(e.title).toBe('#Germany Army reservists called up after drone sightings');
  expect(e.summary).toBe('Details');
});

describe('parseGdelt', () => {
  it('parses articles and surfaces rate-limit text as an error', () => {
    const body = JSON.stringify({
      articles: [{ url: 'https://n.test/a', title: 'Airstrike kills 5 in Gaza', seendate: '20261101T190000Z', domain: 'n.test' }],
    });
    const [e] = parseGdelt(body, src({ kind: 'gdelt', filter: false }));
    expect(e).toMatchObject({ sourceName: 'n.test via GDELT', time: Date.parse('2026-11-01T19:00:00Z'), theatre: 'mideast' });
    expect(() => parseGdelt('Please limit requests to one every 5 seconds', src())).toThrow(/limit requests/);
  });
});

describe('red alerts', () => {
  const cities = parseCities({
    cities: { 'שדרות': { en: 'Sderot', lat: 31.52, lng: 34.59, countdown: 15 }, bad: { en: 'x' } },
  });

  it('parses history groups and active notifications', () => {
    const history = parseRedAlerts([
      { id: 7, alerts: [{ time: 1793560000, cities: ['שדרות'], threat: 0, isDrill: false }] },
    ]);
    const active = parseRedAlerts([{ notificationId: 'n1', time: 1793561000, threat: 5, isDrill: false, cities: ['שדרות'] }]);
    expect(history[0]).toMatchObject({ id: '7-0', time: 1793560000000, threat: 0 });
    expect(active[0]).toMatchObject({ id: 'n1', threat: 5 });
    expect(parseRedAlerts({})).toEqual([]);
  });

  it('builds a critical feed event with English names', () => {
    expect(Object.keys(cities)).toEqual(['שדרות']);
    const e = redAlertToEvent({ id: 'n1', time: NOW, threat: 0, isDrill: false, cities: ['שדרות'] }, cities);
    expect(e).toMatchObject({ title: 'Rocket & missile fire: Sderot', severity: 'critical', lat: 31.52 });
  });
});

describe('mergeEvents', () => {
  const ev = (over: Partial<WarEvent>): WarEvent => ({
    id: 'a', sourceId: 's1', sourceName: 'S1', kind: 'rss', title: 'Russian missile strike hits Kyiv apartment block',
    time: NOW - 60_000, theatre: 'ukraine', severity: 'high', ...over,
  });

  it('collapses the same story from another source', () => {
    const first = mergeEvents({}, [ev({})], NOW);
    const second = mergeEvents(
      first.events,
      [ev({ id: 'b', sourceId: 's2', sourceName: 'S2', title: 'BREAKING: Russian missile strike hits Kyiv apartment block!' })],
      NOW,
    );
    expect(second.added).toHaveLength(0);
    expect(second.events.a.alsoReportedBy).toEqual(['S2']);
  });

  it('keeps distinct stories, skips known ids and drops stale items', () => {
    const r = mergeEvents(
      { a: ev({}) },
      [ev({}), ev({ id: 'c', title: 'Something different happened near Odesa port today' }), ev({ id: 'old', time: NOW - 3 * 86_400_000 })],
      NOW,
    );
    expect(r.added.map((e) => e.id)).toEqual(['c']);
    expect(Object.keys(r.events).sort()).toEqual(['a', 'c']);
  });

  it('never collapses separate siren alerts', () => {
    const a = ev({ id: 'r1', kind: 'redalert', title: 'Rocket & missile fire: Sderot alert zone' });
    const b = ev({ id: 'r2', kind: 'redalert', sourceId: 'x', title: 'Rocket & missile fire: Sderot alert zone' });
    expect(mergeEvents({}, [a, b], NOW).added).toHaveLength(2);
  });

  it('normalises headlines', () => {
    expect(storyKey('LIVE: Gaza ceasefire talks resume')).toBe('gaza ceasefire talks resume');
  });
});

describe('makeCustomSource', () => {
  it('accepts channel names and t.me links', () => {
    expect(makeCustomSource('telegram', 'https://t.me/s/warmonitors')?.target).toBe('warmonitors');
    expect(makeCustomSource('telegram', '@ab')).toBeNull();
    expect(makeCustomSource('rss', 'https://www.example.com/feed')).toMatchObject({ name: 'example.com', custom: true });
    expect(makeCustomSource('rss', 'not a url')).toBeNull();
  });
});

it('stripHtml keeps line breaks and decodes entities', () => {
  expect(stripHtml('a<br/>b &#8217; &lt;c&gt;')).toBe('a\nb ’ <c>');
});
