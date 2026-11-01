import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { mergeEvents } from './merge';
import { DEFAULT_SOURCES } from './sources';
import type { CityInfo, RedAlert, SourceDef, SourceStatus, WarEvent } from './types';

const MAX_ALERTS = 400;

interface TrackerState {
  events: Record<string, WarEvent>;
  status: Record<string, SourceStatus>;
  alerts: RedAlert[];
  /** Persisted settings. */
  disabled: string[];
  custom: SourceDef[];
  cities: Record<string, CityInfo>;

  ingest: (sourceId: string, incoming: WarEvent[]) => WarEvent[];
  fail: (sourceId: string, error: string) => void;
  addAlerts: (incoming: RedAlert[]) => RedAlert[];
  setCities: (cities: Record<string, CityInfo>) => void;
  toggle: (sourceId: string) => void;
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
      custom: [],
      cities: {},

      ingest: (sourceId, incoming) => {
        const { events, added } = mergeEvents(get().events, incoming);
        set((s) => ({
          events,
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

      toggle: (sourceId) =>
        set((s) => ({
          disabled: s.disabled.includes(sourceId)
            ? s.disabled.filter((id) => id !== sourceId)
            : [...s.disabled, sourceId],
        })),

      addCustom: (source) => {
        const exists = [...DEFAULT_SOURCES, ...get().custom].some((s) => s.id === source.id);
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
      partialize: (s) => ({ disabled: s.disabled, custom: s.custom, cities: s.cities }),
    },
  ),
);

export function allSources(custom: SourceDef[]): SourceDef[] {
  return [...DEFAULT_SOURCES, ...custom];
}
