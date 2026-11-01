/**
 * The wars the map can focus on, like liveuamap's per-conflict maps. Each has the areas its
 * events fall in (lat/lng boxes; neighbouring wars may overlap), where to point the camera, and
 * which control layers belong to it.
 */
export type WarId =
  | 'ukraine'
  | 'israel'
  | 'iran'
  | 'yemen'
  | 'sudan'
  | 'libya'
  | 'sahel'
  | 'horn'
  | 'car'
  | 'drc'
  | 'myanmar'
  | 'afpak';

/** [south, north, west, east] in degrees. */
type Box = [number, number, number, number];

export interface War {
  id: WarId;
  label: string;
  /** What the war is, shown in the "Watching" bar. */
  subtitle: string;
  color: string;
  boxes: Box[];
  /** Camera centre and span when the war is picked. */
  view: { lat: number; lng: number; span: number };
  /** Wikipedia control maps (control.ts ids) for this war. */
  control: string[];
  /** Whether DeepStateMap's Ukraine front line belongs to it. */
  deepstate?: boolean;
  /** Whether Israeli siren alerts (Tzeva Adom) are drawn for it. */
  sirens?: boolean;
}

export const WARS: War[] = [
  {
    id: 'ukraine',
    label: 'Ukraine–Russia',
    subtitle: 'Russian invasion of Ukraine',
    color: '#f5c542',
    boxes: [[43, 57, 22, 50]],
    view: { lat: 48.6, lng: 35, span: 9 },
    control: [],
    deepstate: true,
  },
  {
    id: 'israel',
    label: 'Israel · Gaza',
    subtitle: 'Israel, Gaza and the West Bank',
    color: '#4ea1ff',
    // Israel, Gaza, the West Bank and the Golan.
    boxes: [[29.3, 33.4, 34, 35.9]],
    view: { lat: 31.7, lng: 35, span: 2.6 },
    // Event symbols only: the Wikipedia town map is too dense here (decided 2026-11-01).
    control: [],
    sirens: true,
  },
  {
    // Kept as 'iran' so a saved choice from before still works.
    id: 'iran',
    label: 'Israel · Iran · Iraq · Lebanon · US',
    subtitle: 'Regional war: Israel, Hezbollah, Iran, Iraqi militias and US forces',
    color: '#e07a5f',
    // Israel; south Lebanon; north Lebanon and the Bekaa (stops short of Damascus); Iraq and Iran
    // (stepped along the Syrian border); the Gulf, where US bases and ships and Hormuz are.
    boxes: [
      [29.3, 33.4, 34, 35.9],
      [33.0, 33.9, 35.0, 35.95],
      [33.9, 34.7, 35.5, 36.65],
      [24, 33.4, 38.8, 63.5],
      [33.4, 35.5, 41.2, 63.5],
      [35.5, 40, 42.2, 63.5],
      [22, 30.5, 46.5, 57],
    ],
    view: { lat: 31, lng: 46, span: 22 },
    // Event symbols only: the Wikipedia town map is too dense here (decided 2026-11-01).
    control: [],
    sirens: true,
  },
  {
    id: 'yemen',
    label: 'Yemen · Red Sea',
    subtitle: 'Yemen war and Red Sea shipping attacks',
    color: '#ff8a3d',
    boxes: [
      [12, 19, 41.5, 54],
      [12, 22, 38.5, 43.6],
    ],
    view: { lat: 15.5, lng: 45, span: 9 },
    control: ['yemen'],
  },
  {
    id: 'sudan',
    label: 'Sudan',
    subtitle: 'Sudanese civil war (SAF vs RSF)',
    color: '#c77dff',
    boxes: [[3.5, 22, 21.8, 38.5]],
    view: { lat: 14, lng: 30, span: 15 },
    control: ['sudan'],
  },
  {
    id: 'libya',
    label: 'Libya',
    subtitle: 'Libyan conflict',
    color: '#d4a373',
    boxes: [[19.5, 33.2, 9.3, 25.2]],
    view: { lat: 27, lng: 17, span: 14 },
    control: ['libya'],
  },
  {
    id: 'sahel',
    label: 'Sahel · Nigeria',
    subtitle: 'Mali, Burkina Faso, Niger and Nigeria insurgencies',
    color: '#2ec4b6',
    boxes: [[4, 25, -12.3, 16]],
    view: { lat: 14, lng: 2, span: 20 },
    control: ['sahel', 'nigeria'],
  },
  {
    id: 'horn',
    label: 'Ethiopia · Somalia',
    subtitle: 'Ethiopian conflicts and Somali civil war',
    color: '#80ed99',
    boxes: [[-1.7, 15, 33, 51.5]],
    view: { lat: 7, lng: 42, span: 16 },
    control: ['ethiopia', 'somalia'],
  },
  {
    id: 'car',
    label: 'Central African Rep.',
    subtitle: 'Central African Republic civil war',
    color: '#b5838d',
    boxes: [[2.2, 11, 14.4, 27.5]],
    view: { lat: 6.6, lng: 20.9, span: 9 },
    control: ['car'],
  },
  {
    id: 'drc',
    label: 'DR Congo',
    subtitle: 'Eastern Congo (M23 and others)',
    color: '#ffb4a2',
    boxes: [[-13.5, 5.4, 12, 31.3]],
    view: { lat: -1.5, lng: 28.5, span: 8 },
    control: [],
  },
  {
    id: 'myanmar',
    label: 'Myanmar',
    subtitle: 'Myanmar civil war',
    color: '#f28482',
    boxes: [[9.5, 28.6, 92, 101.2]],
    view: { lat: 20.5, lng: 96.5, span: 14 },
    control: ['myanmar'],
  },
  {
    id: 'afpak',
    label: 'Pakistan · Afghanistan',
    subtitle: 'Pakistan, Afghanistan and Kashmir',
    color: '#a0c4ff',
    boxes: [[23.5, 38.5, 60.5, 77.8]],
    view: { lat: 31, lng: 69, span: 14 },
    control: [],
  },
];

export const WAR_BY_ID = Object.fromEntries(WARS.map((w) => [w.id, w])) as Record<WarId, War>;

export function inWar(war: War, lat: number, lng: number): boolean {
  return war.boxes.some(([s, n, w, e]) => lat >= s && lat <= n && lng >= w && lng <= e);
}

/**
 * The war a point belongs to. Areas overlap at borders, so the most specific match wins: the war
 * whose smallest box containing the point is smallest (Beirut is in Lebanon's small box before the big Iraq/Iran one).
 * Ties go to the war listed first.
 */
export function warAt(lat: number, lng: number): War | undefined {
  let best: War | undefined;
  let bestArea = Infinity;
  for (const w of WARS) {
    for (const [s, n, west, e] of w.boxes) {
      if (lat < s || lat > n || lng < west || lng > e) continue;
      const area = (n - s) * (e - west);
      if (area < bestArea) {
        best = w;
        bestArea = area;
      }
    }
  }
  return best;
}

/** 48 hours: everything the app keeps, so the map's time window doesn't change what's quiet. */
export const QUIET_WINDOW_MS = 48 * 3600_000;

/** Located reports per war over the last 48 hours. */
export function warActivity(
  events: { lat?: number; lng?: number; time: number }[],
  now = Date.now(),
): Record<WarId, number> {
  const counts = Object.fromEntries(WARS.map((w) => [w.id, 0])) as Record<WarId, number>;
  for (const e of events) {
    if (e.lat == null || e.lng == null || now - e.time > QUIET_WINDOW_MS) continue;
    for (const w of WARS) if (inWar(w, e.lat, e.lng)) counts[w.id]++;
  }
  return counts;
}

/** Quiet: no located reports at all in the last 48 hours. */
export const isQuiet = (activity: Record<WarId, number>, id: WarId) => activity[id] === 0;
