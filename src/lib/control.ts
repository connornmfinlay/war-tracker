/**
 * Town-by-town control maps from Wikipedia's "<war> detailed map" Lua modules (CC BY-SA,
 * maintained by Wikipedia editors). Each module lists marks ({lat, long, mark = "<icon file>",
 * label}) and a caption whose legend pairs each icon file with the force that holds the town.
 */
import type { Theatre } from './types';

export interface ConflictMap {
  id: string;
  name: string;
  module: string;
  theatre: Theatre;
  /**
   * Pairs of dot colours (legend words) on the same side, whose neighbouring towns are not a
   * front line, e.g. Israeli settlements next to Palestinian Authority towns.
   */
  allied?: [string, string][];
}

export const CONFLICT_MAPS: ConflictMap[] = [
  {
    id: 'israel',
    name: 'Israel / Gaza / Lebanon',
    module: 'Israeli-Palestinian conflict detailed map',
    theatre: 'mideast',
    // Israel, Palestinian Authority, Jordan; Hezbollah, Lebanese army, Lebanese locals.
    allied: [
      ['blue', 'green0d0'],
      ['blue', 'teal'],
      ['green0d0', 'teal'],
      ['red', 'grey'],
      ['red', 'purple'],
      ['grey', 'purple'],
    ],
  },
  { id: 'yemen', name: 'Yemen', module: 'Yemeni Civil War detailed map', theatre: 'redsea' },
  { id: 'sudan', name: 'Sudan', module: '2023 Sudanese Clashes detailed map', theatre: 'sudan' },
  { id: 'myanmar', name: 'Myanmar', module: 'Myanmar Civil War detailed map', theatre: 'asia' },
  { id: 'sahel', name: 'Mali / Sahel', module: 'Mali War detailed map', theatre: 'africa' },
  {
    id: 'somalia',
    name: 'Somalia',
    module: 'Somali Civil War detailed map',
    theatre: 'africa',
    // Federal government, Jubaland and Puntland.
    allied: [
      ['red', 'green'],
      ['red', 'purple'],
      ['green', 'purple'],
    ],
  },
  {
    id: 'ethiopia',
    name: 'Ethiopia',
    module: 'Ethiopian wars and insurgencies detailed map',
    theatre: 'africa',
  },
  { id: 'nigeria', name: 'Nigeria', module: 'Nigerian insurgency detailed map', theatre: 'africa' },
  {
    id: 'car',
    name: 'Central African Republic',
    module: 'Central African Republic Civil War detailed map',
    theatre: 'africa',
  },
  { id: 'libya', name: 'Libya', module: 'Libyan Civil War detailed map', theatre: 'africa' },
];

export function moduleUrl(m: ConflictMap): string {
  return `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(`Module:${m.module}`)}&action=raw`;
}

export interface ControlPoint {
  lat: number;
  lng: number;
  name: string;
  /** One force, or two when the town is contested / under mixed control. */
  colors: string[];
  holders: string[];
  /** Wikipedia's dot size, used to show the biggest towns first when zoomed out. */
  size: number;
  /** One of the war's biggest cities. */
  major?: boolean;
  /** Contested, or next to a town held by an opposing force. */
  front?: boolean;
}

/** Bump when what's stored per layer changes, so cached layers are refetched. */
export const CONTROL_FORMAT = 2;

export interface ControlLayer {
  id: string;
  fetched: number;
  format?: number;
  points: ControlPoint[];
}

const COLORS: Record<string, string> = {
  red: '#e53935',
  darkred: '#8b1a1a',
  blue: '#1e88e5',
  green: '#2e9d3a',
  green0d0: '#22dd22',
  greenff4: '#7cdc00',
  lime: '#7cdc00',
  yellow: '#ffe83b',
  grey: '#9a9a9a',
  gray: '#9a9a9a',
  black: '#1a1a1a',
  purple: '#8e24aa',
  orange: '#fb8c00',
  teal: '#00897b',
  cyan: '#00bcd4',
  magenta: '#e040fb',
  deeppink: '#ff1493',
  lightgrey: '#d3d3d3',
  darkslategray: '#2f4f4f',
  ochre: '#cc7722',
  coral: '#ff7f50',
  bisque: '#ffe4c4',
  white: '#ffffff',
  pink: '#f48fb1',
  brown: '#8d6e63',
  olive: '#808000',
  bluishmagenta: '#b05cc8',
  darkgreen: '#1b5e20',
};

/** Colour word(s) an icon file stands for, or null for icons that aren't town-control dots. */
export function iconColors(file: string): string[] | null {
  const f = file.toLowerCase().replace(/_/g, ' ').trim();
  if (f === 'whitedot.svg') return ['white'];
  // "Location dot red.svg", "Dot green 0d0.svg", "Map-dot-grey-68a.svg", "Location dot ochre200.png"
  let m = f.match(
    /^(?:location dot|dot|map-dot)[ -]([a-z ]+?)(?:[ -]?(0d0|ff4|68a|200))?(?: svg)?\.(?:svg|png)$/,
  );
  if (m) {
    const word = m[1].replace(/\s+/g, '');
    if (word === 'green' && m[2]) return [`green${m[2]}`];
    return [word];
  }
  // Contested: "80x80-red-lime-anim.gif", "Blue-lime-green-square-anim.gif"
  m =
    f.match(/^80x80-([a-z]+)-([a-z]+)-anim\.gif$/) ??
    f.match(/^([a-z]+)-([a-z]+)(?:-[a-z]+)?-square-anim\.gif$/);
  if (m) return [m[1], m[2]];
  // Stable mixed control: "Map-ctl2-red+lime.svg"
  m = f.match(/^map-ctl2-([a-z-]+)\+([a-z-]+)\.(?:svg|png)$/);
  if (m) return [m[1].replace(/-/g, ''), m[2].replace(/-/g, '')];
  return null;
}

const colorOf = (word: string) => COLORS[word] ?? COLORS[word.replace(/\d+$/, '')] ?? '#bbbbbb';

const unwiki = (s: string) =>
  s
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Reads "[[File:<icon>|11px]] <force>" pairs from the module caption. Keyed by colour word. */
export function parseLegend(lua: string): Record<string, string> {
  const caption = lua.match(/caption\s*=\s*\[(=*)\[([\s\S]*?)\]\1\]/)?.[2] ?? '';
  const clean = caption.replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>|<!--[\s\S]*?-->/g, '');
  const out: Record<string, string> = {};
  const re = /\[\[(?:File|Image):([^|\]]+)[^\]]*\]\]\s*((?:[^[<;\n]|\[\[(?!File|Image)[^\]]*\]\])*)/gi;
  for (const [, file, text] of clean.matchAll(re)) {
    const colors = iconColors(file);
    if (!colors || colors.length !== 1) continue;
    const label = unwiki(text)
      .replace(/^(?:under (?:the )?control of (?:the )?)/i, '')
      .replace(/[\s:;,.]+$/, '');
    if (label && !/rural presence|^\d+px/i.test(label) && !out[colors[0]]) out[colors[0]] = label;
  }
  return out;
}

const field = (entry: string, name: string) =>
  entry
    .match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|(-?[\\d.]+))`))
    ?.slice(1)
    .find((v) => v != null);

/** Parses a detailed-map module into coloured town points. */
export function parseControlModule(lua: string): ControlPoint[] {
  const legend = parseLegend(lua);
  // Drop Lua comments (block first, then line) so commented-out towns are ignored.
  const code = lua.replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, '').replace(/--[^\n]*/g, '');
  const points: ControlPoint[] = [];
  for (const [entry] of code.matchAll(/\{[^{}]*\blat\s*=[^{}]*\}/g)) {
    const lat = parseFloat(field(entry, 'lat') ?? '');
    const lng = parseFloat(field(entry, 'long') ?? '');
    const mark = field(entry, 'mark');
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !mark) continue;
    const words = iconColors(mark);
    if (!words) continue;
    const name = unwiki(field(entry, 'label') ?? '') || unwiki(field(entry, 'link') ?? '') || 'Unnamed place';
    points.push({
      lat,
      lng,
      name,
      colors: words.map(colorOf),
      holders: words.map((w) => legend[w] ?? 'Unidentified force'),
      size: parseFloat(field(entry, 'marksize') ?? '') || 4,
    });
  }
  // Some modules list a town twice at the same spot; keep the bigger mark.
  const byCoord = new Map<string, ControlPoint>();
  for (const p of points) {
    const k = coordKey(p);
    const prev = byCoord.get(k);
    if (!prev || p.size > prev.size) byCoord.set(k, p);
  }
  return [...byCoord.values()];
}

export const coordKey = (p: { lat: number; lng: number }) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

/**
 * Towns this close to a town held by an opposing force count as front line. Maps with sparse
 * towns (Sudan, the Sahel) need a wider reach, so it grows with the typical gap between towns.
 */
const FRONT_KM_MIN = 10;
const FRONT_KM_MAX = 60;
/** Cities are the largest tenth of a map's towns, and never smaller than this dot size. */
const MIN_CITY_SIZE = 14;

const km = (a: ControlPoint, b: ControlPoint) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));

/** 1.5× the median distance from a town to its nearest neighbour, within the limits above. */
export function frontReach(points: ControlPoint[]): number {
  if (points.length < 2) return FRONT_KM_MIN;
  // A sample is plenty for dense maps (some have 1,000+ towns). Squared flat distances are
  // close enough at these scales and much cheaper than km().
  const step = Math.max(1, Math.floor(points.length / 200));
  const nearest: number[] = [];
  for (let i = 0; i < points.length; i += step) {
    const p = points[i];
    const cos = Math.cos((p.lat * Math.PI) / 180);
    let best = Infinity;
    for (const q of points) {
      if (q === p) continue;
      const dy = q.lat - p.lat;
      const dx = (q.lng - p.lng) * cos;
      const d = dy * dy + dx * dx;
      if (d < best) best = d;
    }
    nearest.push(Math.sqrt(best) * 111);
  }
  nearest.sort((a, b) => a - b);
  const median = nearest[Math.floor(nearest.length / 2)];
  return Math.min(FRONT_KM_MAX, Math.max(FRONT_KM_MIN, median * 1.5));
}

/**
 * Keeps only the towns worth a dot (the base map already names the rest): the biggest cities,
 * and front-line towns, which are contested or near a town held by an opposing force. Forces
 * listed in `allied` don't count as opposing each other.
 */
export function keyPoints(points: ControlPoint[], allied: [string, string][] = []): ControlPoint[] {
  const friends = new Set(
    allied.flatMap(([a, b]) => [`${colorOf(a)}|${colorOf(b)}`, `${colorOf(b)}|${colorOf(a)}`]),
  );
  const opposed = (a: ControlPoint, b: ControlPoint) =>
    b.colors.length === 1 && a.colors[0] !== b.colors[0] && !friends.has(`${a.colors[0]}|${b.colors[0]}`);
  const reach = frontReach(points);
  // Bucket towns into cells at least `reach` wide so each town only checks its neighbours.
  const deg = reach / 111;
  const grid = new Map<string, ControlPoint[]>();
  for (const p of points) {
    const k = `${Math.floor(p.lat / deg)},${Math.floor(p.lng / deg)}`;
    const cell = grid.get(k);
    if (cell) cell.push(p);
    else grid.set(k, [p]);
  }
  const sizes = points.map((p) => p.size).sort((a, b) => a - b);
  const citySize = Math.max(MIN_CITY_SIZE, sizes[Math.floor(sizes.length * 0.9)] ?? MIN_CITY_SIZE);
  const out: ControlPoint[] = [];
  for (const p of points) {
    let front = p.colors.length > 1;
    const ci = Math.floor(p.lat / deg);
    const cj = Math.floor(p.lng / deg);
    for (let di = -1; di <= 1 && !front; di++) {
      for (let dj = -1; dj <= 1 && !front; dj++) {
        for (const q of grid.get(`${ci + di},${cj + dj}`) ?? []) {
          if (opposed(p, q) && km(p, q) < reach) {
            front = true;
            break;
          }
        }
      }
    }
    const major = p.size >= citySize;
    if (front || major) out.push({ ...p, major, front });
  }
  return out;
}
