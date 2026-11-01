import { CONFLICT_MAPS, iconColors, keyPoints, parseControlModule, parseLegend } from '@/lib/control';
import { inWar, WAR_BY_ID, warAt, WARS } from '@/lib/wars';
import { parseDeepState } from '@/lib/frontline';
import { chunkLines, parseGtx } from '@/lib/translate';
import { categoryOf, locate } from '@/lib/geo';
import { isWarRelated, severityOf, theatreOf } from '@/lib/classify';
import { mergeEvents, storyKey } from '@/lib/merge';
import {
  applyTranslation,
  parseBluesky,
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

describe('geo', () => {

  it('prefers the most specific place in the headline', () => {
    expect(locate('Russia launches drones at Kharkiv')?.name).toBe('Kharkiv');
    expect(locate('IDF strikes in Gaza City overnight')?.name).toBe('Gaza City');
    expect(locate('Strikes reported in South Sudan')?.name).toBe('South Sudan');
  });
  it('takes the target country when only countries are named', () => {
    expect(locate('Iran fires missiles at Israel')?.name).toBe('Israel');
  });
  it('refines a country headline with a city from the body', () => {
    expect(locate('Ukraine hit by overnight attack', 'Explosions were heard in Odesa')?.name).toBe('Odesa');
    expect(locate('Ukraine hit by overnight attack', 'Officials in Tehran commented')?.name).toBe('Ukraine');
  });
  it('ignores substrings and returns nothing for unknown places', () => {
    expect(locate('Somali pirates seize boat')).toBeUndefined();
    expect(locate('Storm hits coast')).toBeUndefined();
  });
  it('classifies event types', () => {
    expect(categoryOf('Shahed drones shot down over Kyiv')).toBe('drone');
    expect(categoryOf('Ballistic missile intercepted')).toBe('missile');
    expect(categoryOf('Airstrike on Khan Younis')).toBe('airstrike');
    expect(categoryOf('Heavy shelling in Kherson')).toBe('artillery');
    expect(categoryOf('Houthis target tanker in Red Sea')).toBe('naval');
    expect(categoryOf('Ceasefire talks resume')).toBe('politics');
  });
  it('tags parsed events with location and category', () => {
    const xml = `<rss><channel><item><title>Russian drone attack on Kharkiv</title><link>https://x.test/k</link><guid>k</guid></item></channel></rss>`;
    expect(parseFeed(xml, src())[0]).toMatchObject({
      place: 'Kharkiv', precision: 2, category: 'drone', theatre: 'ukraine',
      lat: expect.any(Number), lng: expect.any(Number),
    });
  });
});

describe('front lines', () => {
  const sq = (x: number, y: number) => [[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0], [x, y, 0]];
  const feature = (name: string, type: string, coordinates: unknown) => ({
    type: 'Feature', properties: { name }, geometry: { type, coordinates },
  });
  it('keeps occupied, contested and attack arrows, drops liberated and satire', () => {
    const json = {
      datetime: '31.10 o 17:27',
      map: {
        features: [
          feature('Окуповано /// Occupied /// geoJSON.status.occupied\n', 'Polygon', [sq(37, 48), sq(37.2, 48.2)]),
          feature('Статус невідомий /// Unknown status /// geoJSON.status.unknown', 'Polygon', [sq(36, 47)]),
          feature('Окупований Крим /// Occupied Crimea /// geoJSON.territories.crimea', 'MultiPolygon', [[sq(33, 44)], [sq(35, 45)]]),
          feature('Звільнено /// Liberated /// geoJSON.status.dismissed', 'Polygon', [sq(30, 50)]),
          feature('East Prussia /// geoJSON.territories.prussia', 'Polygon', [sq(20, 54)]),
          feature('Напрямок удару /// Direction of attack /// geoJSON.status.attack_direction', 'Point', [37.5, 48.4, 0]),
          feature('Крейсер Москва /// geoJSON.moskow_cruiser', 'Point', [30.9, 45.1, 0]),
        ],
      },
    };
    const f = parseDeepState(json, NOW);
    expect(f.updated).toBe('31.10 o 17:27');
    expect(f.areas.map((a) => a.kind)).toEqual(['occupied', 'contested', 'occupied', 'occupied']);
    expect(f.areas[0].outer[0]).toEqual({ latitude: 48, longitude: 37 });
    expect(f.areas[0].holes).toHaveLength(1);
    expect(f.attacks).toEqual([{ latitude: 48.4, longitude: 37.5 }]);
  });
  it('rejects responses without features', () => {
    expect(() => parseDeepState({ error: 'x' })).toThrow();
  });
});

describe('translation', () => {
  it('rebuilds lines from a gtx reply', () => {
    const reply = [[['hello\n', 'שלום\n'], ['\n', '\n'], ['Explosion in Tel Aviv', 'פיצוץ בתל אביב']], null, 'iw'];
    expect(parseGtx(reply)).toEqual(['hello', '', 'Explosion in Tel Aviv']);
  });
  it('chunks lines under the size limit without splitting a line', () => {
    expect(chunkLines(['aaaa', 'bbbb', 'cc'], 10)).toEqual([['aaaa', 'bbbb'], ['cc']]);
  });
  it('re-classifies translated items on their English text', () => {
    const source = src({ id: 'reg-ynet', name: 'Ynet', lang: 'iw', country: 'Israel', filter: false });
    const [raw] = parseFeed(
      `<rss><channel><item><title>פיצוץ בתל אביב</title><guid>y1</guid></item></channel></rss>`,
      source,
    );
    expect(raw.place).toBeUndefined();
    const e = applyTranslation(raw, source, 'Missile explosion in Tel Aviv', '');
    expect(e).toMatchObject({
      title: 'Missile explosion in Tel Aviv', originalTitle: 'פיצוץ בתל אביב', lang: 'iw', country: 'Israel',
      place: 'Tel Aviv', category: 'missile', theatre: 'mideast', severity: 'high',
    });
  });
});

describe('translator rate limiting', () => {
  it('pauses after a 429 without sending more requests', async () => {
    const { translateLines, translationPausedFor, TranslateUnavailable } = jest.requireActual('@/lib/translate');
    const fetchMock = jest.fn(async () => ({ ok: false, status: 429, headers: { get: () => 'text/html' } }));
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
    await expect(translateLines(['שלום'], 'iw')).rejects.toBeInstanceOf(TranslateUnavailable);
    expect(translationPausedFor()).toBeGreaterThan(0);
    await expect(translateLines(['מלחמה'], 'iw')).rejects.toBeInstanceOf(TranslateUnavailable);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('wikipedia control maps', () => {
  const lua = `return {
  marks = {
    -- Khartoum state
    { lat = "15.501", long = "32.56", mark = "Location dot red.svg", marksize = "20", label = "[[Khartoum]]", link = "Khartoum" },
    {lat= 13.63, long= 25.35, mark= "Location dot blue.svg", marksize=14, label= "[[El Fasher|Al-Fashir]]"},
    { lat = '12.05', long = '24.88', mark = '80x80-red-blue-anim.gif', marksize = 10, label = 'Nyala' },
    { lat = "12.0", long = "30.0", mark = "Map-peak-red.svg", marksize = "4", label = "Some hill" },
    --{ lat = "14.4", long = "33.5", mark = "Location dot red.svg", label = "Commented out" },
    { lat = "11.0", long = "29.7", mark = "Location dot green.svg", label = "Kadugli" },
  },
  containerArgs = {
    caption = [=[Hold cursor over location.<br/>
[[File:Location dot red.svg|11px]] Under control of the [[Sudanese Armed Forces]]<br/>
[[File:Location dot blue.svg|11px]] Under control of the [[Rapid Support Forces|RSF]]<ref>x</ref><br/>
[[File:4x4dot-black.svg|11px]] Rural presence]=],
  },
}`;
  it('reads the legend from the caption', () => {
    expect(parseLegend(lua)).toEqual({ red: 'Sudanese Armed Forces', blue: 'RSF' });
  });
  it('turns marks into coloured towns, skipping comments and non-town icons', () => {
    const pts = parseControlModule(lua);
    expect(pts.map((p) => p.name)).toEqual(['Khartoum', 'Al-Fashir', 'Nyala', 'Kadugli']);
    expect(pts[0]).toMatchObject({ lat: 15.501, lng: 32.56, holders: ['Sudanese Armed Forces'], size: 20 });
    expect(pts[2].holders).toEqual(['Sudanese Armed Forces', 'RSF']);
    expect(pts[2].colors).toHaveLength(2);
    expect(pts[3].holders).toEqual(['Unidentified force']);
  });
  it('recognises icon colour names', () => {
    expect(iconColors('Dot green 0d0.svg')).toEqual(['green0d0']);
    expect(iconColors('Map-dot-grey-68a.svg')).toEqual(['grey']);
    expect(iconColors('Dot_yellow_ff4.svg')).toEqual(['yellow']);
    expect(iconColors('Location dot dark red.svg')).toEqual(['darkred']);
    expect(iconColors('Blue-lime-green-square-anim.gif')).toEqual(['blue', 'lime']);
    expect(iconColors('Abm-red-icon.png')).toBeNull();
  });
});

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('data saver', () => {
  it('slows polling only on mobile data with the saver on', () => {
    const { savingData } = jest.requireActual('@/lib/poller');
    const { useTracker } = jest.requireActual('@/lib/store');
    useTracker.setState({ cellular: false, dataSaver: true });
    expect(savingData()).toBe(false);
    useTracker.setState({ cellular: true });
    expect(savingData()).toBe(true);
    useTracker.setState({ dataSaver: false });
    expect(savingData()).toBe(false);
  });
});

describe('render stability', () => {
  it('returns the same events object when a poll brings nothing new', () => {
    const e = { id: 'a:1', sourceId: 'a', sourceName: 'A', kind: 'rss', title: 'Missile strike on Kharkiv overnight', time: NOW - 1000, theatre: 'ukraine', severity: 'high' } as WarEvent;
    const first = mergeEvents({}, [e], NOW).events;
    expect(mergeEvents(first, [e], NOW).events).toBe(first);
    expect(mergeEvents(first, [], NOW).events).toBe(first);
  });
  it('drops duplicate towns listed twice in a module', () => {
    const lua = `return { marks = {
      { lat = "16.257", long = "43.058", mark = "Location dot red.svg", marksize = "6", label = "A" },
      { lat = "16.257", long = "43.058", mark = "Dot green 0d0.svg", marksize = "10", label = "A" },
    } }`;
    const pts = parseControlModule(lua);
    expect(pts).toHaveLength(1);
    expect(pts[0].size).toBe(10);
  });
});

describe('wars', () => {
  it('places events in the right war', () => {
    expect(warAt(49.99, 36.23)?.id).toBe('ukraine'); // Kharkiv
    expect(warAt(31.5, 34.47)?.id).toBe('israel'); // Gaza City
    expect(warAt(33.51, 36.29)).toBeUndefined(); // Damascus: no Syria war any more
    expect(warAt(35.33, 40.14)).toBeUndefined(); // Deir ez-Zor stays out of the Iraq/Iran area
    expect(warAt(34.0, 36.2)?.id).toBe('iran'); // Baalbek, Lebanon
    expect(warAt(33.89, 35.5)?.id).toBe('iran'); // Beirut
    expect(warAt(35.69, 51.39)?.id).toBe('iran'); // Tehran
    expect(warAt(33.32, 44.37)?.id).toBe('iran'); // Baghdad
    expect(warAt(26.57, 56.25)?.id).toBe('iran'); // Strait of Hormuz
    expect(warAt(26.2, 50.6)?.id).toBe('iran'); // Bahrain (US 5th Fleet)
    expect(inWar(WAR_BY_ID.iran, 32.08, 34.78)).toBe(true); // Tel Aviv is in both Israel wars
    expect(inWar(WAR_BY_ID.israel, 33.89, 35.5)).toBe(false); // Beirut isn't in Israel · Gaza
    expect(warAt(15.37, 44.19)?.id).toBe('yemen'); // Sanaa
    expect(warAt(13.63, 25.35)?.id).toBe('sudan'); // El Fasher
    expect(warAt(19.62, 37.22)?.id).toBe('sudan'); // Port Sudan, not the Red Sea box
    expect(warAt(16.84, 96.17)?.id).toBe('myanmar'); // Yangon
    expect(warAt(51.5, -0.1)).toBeUndefined(); // London
    expect(inWar(WAR_BY_ID.israel, 33.0, 35.75)).toBe(true);
  });
  it('only lists control maps that exist', () => {
    const ids = new Set(CONFLICT_MAPS.map((m) => m.id));
    for (const w of WARS) for (const c of w.control) expect(ids.has(c)).toBe(true);
    // Every control map belongs to some war, so none is unreachable.
    for (const id of ids) expect(WARS.some((w) => w.control.includes(id))).toBe(true);
  });
});

describe('key towns', () => {
  const town = (name: string, lat: number, lng: number, color: string, size = 6, contested?: string) => ({
    name, lat, lng, size, colors: contested ? [color, contested] : [color], holders: [name],
  });
  it('keeps big cities and front-line towns, drops quiet small towns', () => {
    const pts = [
      town('Capital', 15.5, 32.5, '#e53935', 35), // big city
      town('Quiet', 14.0, 33.0, '#e53935'), // small, only its own side around
      town('Contested', 13.0, 30.0, '#e53935', 6, '#1e88e5'),
      town('FrontA', 12.0, 25.0, '#e53935'), // ~5 km from FrontB, opposing force
      town('FrontB', 12.0, 25.045, '#1e88e5'),
      town('FarB', 10.0, 20.0, '#1e88e5'),
      ...Array.from({ length: 10 }, (_, i) => town(`Filler${i}`, 5 + i * 0.1, 40, '#e53935', 4)),
    ];
    const kept = keyPoints(pts);
    expect(kept.map((p) => p.name).sort()).toEqual(['Capital', 'Contested', 'FrontA', 'FrontB']);
    expect(kept.find((p) => p.name === 'Capital')).toMatchObject({ major: true, front: false });
    expect(kept.find((p) => p.name === 'FrontA')).toMatchObject({ major: false, front: true });
  });
  it('does not treat allied forces as a front line', () => {
    const pts = [town('Settlement', 31.9, 35.2, '#1e88e5'), town('Village', 31.9, 35.23, '#22dd22')];
    expect(keyPoints(pts)).toHaveLength(2);
    expect(keyPoints(pts, [['blue', 'green0d0']])).toHaveLength(0);
  });
});

describe('bluesky and opt-in sources', () => {
  it('parses an author feed, skipping reposts', () => {
    const body = JSON.stringify({
      feed: [
        { post: { uri: 'at://did:plc:x/app.bsky.feed.post/abc123', author: { handle: 'noelreports.com' },
          record: { text: 'Explosions reported in Kherson after drone attack\nMore details soon', createdAt: '2026-11-01T19:00:00Z' } } },
        { reason: { $type: 'app.bsky.feed.defs#reasonRepost' }, post: { uri: 'at://did:plc:y/app.bsky.feed.post/zzz',
          record: { text: 'Someone else post about missiles', createdAt: '2026-11-01T19:00:00Z' } } },
      ],
    });
    const out = parseBluesky(body, src({ id: 'bsky-noel', kind: 'bluesky', target: 'noelreports.com', filter: false }));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      id: 'bsky-noel:abc123', title: 'Explosions reported in Kherson after drone attack', summary: 'More details soon',
      url: 'https://bsky.app/profile/noelreports.com/post/abc123', place: 'Kherson', category: 'drone',
      time: Date.parse('2026-11-01T19:00:00Z'),
    });
  });
  it('files posts from conflict-specific sources under their region', () => {
    const body = JSON.stringify({ feed: [{ post: { uri: 'at://d/app.bsky.feed.post/1',
      record: { text: 'Junta airstrike kills villagers in Sagaing township', createdAt: '2026-11-01T19:00:00Z' } } }] });
    const [e] = parseBluesky(body, src({ kind: 'bluesky', target: 'frontiermyanmar.bsky.social', filter: false, theatre: 'asia' }));
    expect(e.theatre).toBe('asia');
  });
  it('accepts Bluesky handles and profile links as custom sources', () => {
    expect(makeCustomSource('bluesky', '@Someone.bsky.social')?.target).toBe('someone.bsky.social');
    expect(makeCustomSource('bluesky', 'https://bsky.app/profile/reuters.com')?.target).toBe('reuters.com');
    expect(makeCustomSource('bluesky', 'not a handle')).toBeNull();
  });
  it('keeps opt-in sources off until enabled', () => {
    const { isOn } = jest.requireActual('@/lib/store');
    const s = src({ id: 'tg-presstv', optIn: true });
    expect(isOn(s, [], [])).toBe(false);
    expect(isOn(s, [], ['tg-presstv'])).toBe(true);
    expect(isOn(src({ id: 'bbc' }), [], [])).toBe(true);
    expect(isOn(src({ id: 'bbc' }), ['bbc'], [])).toBe(false);
  });
});

describe('quiet wars', () => {
  it('counts located reports per war over 48 h', () => {
    const { warActivity, isQuiet } = jest.requireActual('@/lib/wars');
    const at = (lat: number, lng: number, hoursAgo: number) => ({ lat, lng, time: NOW - hoursAgo * 3600_000 });
    const events = [
      at(49.99, 36.23, 1), at(50.45, 30.52, 5), at(46.48, 30.72, 30), // Ukraine x3
      at(13.63, 25.35, 2), at(15.5, 32.56, 60), // Sudan: one recent, one too old
      { time: NOW }, // not located
    ];
    const a = warActivity(events, NOW);
    expect(a.ukraine).toBe(3);
    expect(a.sudan).toBe(1);
    expect(isQuiet(a, 'ukraine')).toBe(false);
    expect(isQuiet(a, 'sudan')).toBe(false); // one report is enough to stay visible
    expect(isQuiet(a, 'myanmar')).toBe(true);
  });
});
