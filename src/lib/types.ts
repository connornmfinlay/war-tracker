export type SourceKind = 'rss' | 'telegram' | 'gdelt' | 'redalert';

export type Theatre =
  | 'mideast'
  | 'ukraine'
  | 'redsea'
  | 'sudan'
  | 'africa'
  | 'asia'
  | 'americas'
  | 'other';

export type Severity = 'critical' | 'high' | 'normal';

export interface WarEvent {
  id: string;
  sourceId: string;
  sourceName: string;
  kind: SourceKind;
  title: string;
  summary?: string;
  url?: string;
  /** Epoch milliseconds when the source published it. */
  time: number;
  theatre: Theatre;
  severity: Severity;
  /** Other sources that reported the same story. */
  alsoReportedBy?: string[];
  lat?: number;
  lng?: number;
}

export interface SourceDef {
  id: string;
  name: string;
  kind: SourceKind;
  /** Feed URL for rss, channel name for telegram, query for gdelt. */
  target: string;
  /** Keep only items that look war-related (for general news feeds). */
  filter: boolean;
  intervalSec: number;
  custom?: boolean;
}

export interface SourceStatus {
  ok: boolean;
  lastFetch: number;
  count: number;
  error?: string;
}

export interface RedAlert {
  id: string;
  /** Epoch milliseconds. */
  time: number;
  threat: number;
  isDrill: boolean;
  cities: string[];
}

export interface CityInfo {
  en: string;
  lat: number;
  lng: number;
  countdown?: number;
}
