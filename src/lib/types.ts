import type { Category, Precision } from './geo';

export type SourceKind = 'rss' | 'telegram' | 'bluesky' | 'gdelt' | 'redalert' | 'frontline';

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
  /** Where it happened, when a known place is named (see geo.ts). */
  lat?: number;
  lng?: number;
  place?: string;
  precision?: Precision;
  /** Event type, drives the map icon. */
  category?: Category;
  /** Set on items machine-translated from another language. */
  lang?: string;
  country?: string;
  originalTitle?: string;
  originalSummary?: string;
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
  /** Feed language (Google Translate code); set on regional sources that get translated. */
  lang?: string;
  /** Country or audience the outlet reports for, used to group the Regional tab. */
  country?: string;
  /** Region to file its items under when the text doesn't name one (conflict-specific sources). */
  theatre?: Theatre;
  /** Off until switched on in Sources (state media and partisan channels). */
  optIn?: boolean;
  /** Shown under the name in Sources, e.g. "Iranian state media". */
  note?: string;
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
