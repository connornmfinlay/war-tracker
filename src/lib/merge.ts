import type { WarEvent } from './types';

export const MAX_AGE_MS = 48 * 3600_000;
export const MAX_EVENTS = 1500;
const SAME_STORY_WINDOW_MS = 6 * 3600_000;

/** Normalised headline used to spot the same story from different outlets. */
export function storyKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/^(breaking|live|update|watch|video)\s*[:\-–|]\s*/i, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 10)
    .join(' ');
}

export interface MergeResult {
  events: Record<string, WarEvent>;
  added: WarEvent[];
}

export function mergeEvents(
  existing: Record<string, WarEvent>,
  incoming: WarEvent[],
  now = Date.now(),
): MergeResult {
  const events = { ...existing };
  const byStory = new Map<string, string>();
  for (const e of Object.values(events)) {
    if (e.kind !== 'redalert') byStory.set(storyKey(e.title), e.id);
  }
  const added: WarEvent[] = [];
  let changed = false;
  for (const e of incoming) {
    if (events[e.id] || now - e.time > MAX_AGE_MS) continue;
    const key = e.kind === 'redalert' ? '' : storyKey(e.title);
    const dupId = key.split(' ').length >= 4 ? byStory.get(key) : undefined;
    const dup = dupId ? events[dupId] : undefined;
    if (dup && dup.sourceId !== e.sourceId && Math.abs(dup.time - e.time) < SAME_STORY_WINDOW_MS) {
      const also = dup.alsoReportedBy ?? [];
      if (!also.includes(e.sourceName) && dup.sourceName !== e.sourceName) {
        events[dup.id] = { ...dup, alsoReportedBy: [...also, e.sourceName] };
        changed = true;
      }
      continue;
    }
    events[e.id] = e;
    if (key) byStory.set(key, e.id);
    added.push(e);
  }
  const pruned = prune(events, now);
  // Hand back the same object when nothing changed so screens don't re-render on every poll.
  if (
    !added.length &&
    !changed &&
    pruned === events &&
    Object.keys(pruned).length === Object.keys(existing).length
  ) {
    return { events: existing, added };
  }
  return { events: pruned, added };
}

function prune(events: Record<string, WarEvent>, now: number): Record<string, WarEvent> {
  const list = Object.values(events).filter((e) => now - e.time <= MAX_AGE_MS);
  if (list.length === Object.keys(events).length && list.length <= MAX_EVENTS) return events;
  list.sort((a, b) => b.time - a.time);
  return Object.fromEntries(list.slice(0, MAX_EVENTS).map((e) => [e.id, e]));
}
