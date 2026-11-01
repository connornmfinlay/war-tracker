/** Front lines from DeepStateMap (deepstatemap.live), the Ukrainian OSINT control map. */

export const DEEPSTATE_URL = 'https://deepstatemap.live/api/history/last';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export type AreaKind = 'occupied' | 'contested';

export interface Area {
  kind: AreaKind;
  outer: LatLng[];
  holes: LatLng[][];
}

export interface FrontLine {
  /** DeepState's own timestamp text, e.g. "31.10 o 17:27". */
  updated: string;
  fetched: number;
  areas: Area[];
  /** Arrows DeepState draws where Russian forces are attacking. */
  attacks: LatLng[];
}

// Feature names end in a tag like "geoJSON.status.occupied". Liberated areas are mostly from
// 2022 and the other "territories" entries are satire (Karelia, East Prussia…), so skip them.
const KIND_BY_TAG: Record<string, AreaKind> = {
  'geoJSON.status.occupied': 'occupied',
  'geoJSON.territories.crimea': 'occupied',
  'geoJSON.territories.ordlo': 'occupied',
  'geoJSON.territories.tuzla': 'occupied',
  'geoJSON.status.unknown': 'contested',
};

type Ring = number[][];
interface Feature {
  geometry?: { type: string; coordinates: unknown };
  properties?: { name?: string };
}

const ring = (r: Ring): LatLng[] => r.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));

export function parseDeepState(json: unknown, now = Date.now()): FrontLine {
  const doc = json as { datetime?: string; map?: { features?: Feature[] } };
  const features = doc?.map?.features;
  if (!Array.isArray(features)) throw new Error('Bad DeepState response');
  const areas: Area[] = [];
  const attacks: LatLng[] = [];
  for (const f of features) {
    const tag = f.properties?.name?.match(/geoJSON\.[\w.]+/)?.[0] ?? '';
    const g = f.geometry;
    if (!g) continue;
    if (tag === 'geoJSON.status.attack_direction' && g.type === 'Point') {
      const [lng, lat] = g.coordinates as number[];
      attacks.push({ latitude: lat, longitude: lng });
      continue;
    }
    const kind = KIND_BY_TAG[tag];
    if (!kind) continue;
    const polys =
      g.type === 'Polygon' ? [g.coordinates as Ring[]] : g.type === 'MultiPolygon' ? (g.coordinates as Ring[][]) : [];
    for (const [outer, ...holes] of polys) {
      if (outer?.length >= 3) areas.push({ kind, outer: ring(outer), holes: holes.map(ring) });
    }
  }
  return { updated: doc.datetime ?? '', fetched: now, areas, attacks };
}
