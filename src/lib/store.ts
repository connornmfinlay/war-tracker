import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ControlLayer } from './control';
import type { FrontLine } from './frontline';
import type { WarId } from './wars';
import { mergeEvents } from './merge';
import { DEFAULT_SOURCES, REGIONAL_SOURCES } from './sources';
import type { CityInfo, RedAlert, SourceDef, SourceStatus, WarEvent } from './types';

const MAX_ALERTS = 400;

interface TrackerState {
  events: Record<string, WarEvent>;
  status: Record<string, SourceStatus>;
  alerts: RedAlert[];
  /** Persisted settings. */
  disabled: string[];
  /** Opt-in sources (state media, partisan channels) that have been switched on. */
  enabled: string[];
  custom: SourceDef[];
  cities: Record<string, CityInfo>;
  /** Translated local-language news for the Regional tab. */
  regional: Record<string, WarEvent>;
  frontline: FrontLine | null;
  /** Town control per conflict, from Wikipedia's detailed maps. */
  control: Record<string, ControlLayer>;
  /** True while the phone is on mobile data (not persisted). */
  cellular: boolean;
  /** Persisted: the war the map is focused on. Map layers are only downloaded for this war. */
  watchWar: WarId | 'all';
  /** Persisted: hide war buttons with no reports in the last 48 h. */
  hideQuietWars: boolean;
  /** Persisted: poll less often on mobile data. */
  dataSaver: boolean;
  /** Set once the map has been opened, so the front-line data is only fetched when needed. */
  wantFrontline: boolean;

  ingest: (sourceId: string, incoming: WarEvent[]) => WarEvent[];
  fail: (sourceId: string, error: string) => void;
  addAlerts: (incoming: RedAlert[]) => RedAlert[];
  setCities: (cities: Record<string, CityInfo>) => void;
  ingestRegional: (sourceId: string, incoming: WarEvent[], error?: string) => void;
  setFrontLine: (f: FrontLine) => void;
  setControl: (layer: ControlLayer) => void;
  toggle: (sourceId: string) => void;
  setDataSaver: (on: boolean) => void;
  setWatchWar: (war: WarId | 'all') => void;
  setHideQuietWars: (hide: boolean) => void;
  addCustom: (source: SourceDef) => boolean;
  removeCustom: (sourceId: string) => void;
}

export const useTracker = create<TrackerState>()(
  persist(
    (set, get) => ({
      events: {},
      status: {},
      alerts: [],
      disabled: [],
      enabled: [],
      custom: [],
      cities: {},
      regional: {},
      frontline: null,
      control: {},
      wantFrontline: false,
      cellular: false,
      dataSaver: true,
      watchWar: 'all',
      hideQuietWars: true,

      ingest: (sourceId, incoming) => {
        const { events, added } = mergeEvents(get().events, incoming);
        set((s) => ({
          ...(events !== s.events && { events }),
          status: {
            ...s.status,
            [sourceId]: { ok: true, lastFetch: Date.now(), count: incoming.length },
          },
        }));
        return added;
      },

      fail: (sourceId, error) =>
        set((s) => ({
          status: {
            ...s.status,
            [sourceId]: { ...(s.status[sourceId] ?? { count: 0 }), ok: false, lastFetch: Date.now(), error },
          },
        })),

      addAlerts: (incoming) => {
        const known = new Set(get().alerts.map((a) => a.id));
        const fresh = incoming.filter((a) => !known.has(a.id));
        if (fresh.length) {
          set((s) => ({
            alerts: [...fresh, ...s.alerts].sort((a, b) => b.time - a.time).slice(0, MAX_ALERTS),
          }));
        }
        return fresh;
      },

      setCities: (cities) => set({ cities }),
      setDataSaver: (dataSaver) => set({ dataSaver }),
      setWatchWar: (watchWar) => set({ watchWar }),
      setHideQuietWars: (hideQuietWars) => set({ hideQuietWars }),

      ingestRegional: (sourceId, incoming, error) =>
        set((s) => {
          // Translations replace the untranslated copies stored on an earlier poll.
          const replace = incoming.filter((e) => s.regional[e.id] && e.originalTitle);
          let regional = mergeEvents(
            s.regional,
            incoming.filter((e) => !s.regional[e.id]),
          ).events;
          if (replace.length) {
            regional = { ...regional };
            for (const e of replace) if (regional[e.id]) regional[e.id] = e;
          }
          const count = Object.values(regional).filter((e) => e.sourceId === sourceId).length;
          return {
            regional,
            status: { ...s.status, [sourceId]: { ok: !error, lastFetch: Date.now(), count, error } },
          };
        }),

      setControl: (layer) => set((s) => ({ control: { ...s.control, [layer.id]: layer } })),

      setFrontLine: (frontline) =>
        set((s) => ({
          frontline,
          status: {
            ...s.status,
            deepstate: { ok: true, lastFetch: Date.now(), count: frontline.areas.length },
          },
        })),

      toggle: (sourceId) =>
        set((s) => {
          const src = [...DEFAULT_SOURCES, ...REGIONAL_SOURCES, ...s.custom].find((x) => x.id === sourceId);
          if (src?.optIn) {
            return {
              enabled: s.enabled.includes(sourceId)
                ? s.enabled.filter((id) => id !== sourceId)
                : [...s.enabled, sourceId],
            };
          }
          return {
            disabled: s.disabled.includes(sourceId)
              ? s.disabled.filter((id) => id !== sourceId)
              : [...s.disabled, sourceId],
          };
        }),

      addCustom: (source) => {
        const exists = [...DEFAULT_SOURCES, ...REGIONAL_SOURCES, ...get().custom].some(
          (s) => s.id === source.id,
        );
        if (exists) return false;
        set((s) => ({ custom: [...s.custom, source] }));
        return true;
      },

      removeCustom: (sourceId) =>
        set((s) => {
          const events = Object.fromEntries(
            Object.entries(s.events).filter(([, e]) => e.sourceId !== sourceId),
          );
          return { custom: s.custom.filter((c) => c.id !== sourceId), events };
        }),
    }),
    {
      name: 'war-tracker-settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        disabled: s.disabled,
        enabled: s.enabled,
        custom: s.custom,
        cities: s.cities,
        dataSaver: s.dataSaver,
        watchWar: s.watchWar,
        hideQuietWars: s.hideQuietWars,
      }),
    },
  ),
);

/** Whether a source is switched on: opt-in ones only when enabled, the rest unless disabled. */
export function isOn(src: SourceDef, disabled: string[], enabled: string[]): boolean {
  return src.optIn ? enabled.includes(src.id) : !disabled.includes(src.id);
}

export function allSources(custom: SourceDef[]): SourceDef[] {
  return [...DEFAULT_SOURCES, ...custom];
}

export { REGIONAL_SOURCES };
