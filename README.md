# War Tracker

Real-time feed of war and conflict events, merged from many free sources. Expo / React Native app,
run in Expo Go like the other apps:

```sh
npx expo start --tunnel
```

## Tabs

- **Live**: one timeline from every enabled source, newest first. Filter by region (Middle East,
  Ukraine–Russia, Yemen/Red Sea, Sudan, Africa, Asia, Americas), "Major only" (strikes, missiles,
  sirens, casualties), or search. When several outlets carry the same headline it is shown once with
  "+N sources". Tap a card to open the original. Pull down to refetch everything.
- **Red Alerts**: Israeli Home Front Command sirens via Tzeva Adom, checked every 5 s. A live
  alert shows a red banner on every tab and buzzes the phone. Shows English place names and time to
  shelter.
- **Map**: report counts per region for the last 24 h, plus siren locations in Israel.
- **Sources**: per-source on/off switches and health (items, last fetch, errors). Add any public
  Telegram channel or RSS/Atom feed.

## Sources (no API keys)

| Kind | Sources | Poll |
| --- | --- | --- |
| Sirens | Tzeva Adom (`api.tzevaadom.co.il`) | 5 s |
| Telegram OSINT | War Monitor, Clash Report, OSINTdefender, IDF, Kyiv Independent (`t.me/s/<channel>` previews) | 60 s |
| News index | GDELT DOC 2.0 (thousands of outlets worldwide) | 5 min |
| RSS | BBC, Al Jazeera, Guardian, Times of Israel, Kyiv Independent, DW, France 24, NPR, UN News | 2 min |

General news feeds are filtered to war-related stories; war-specific sources are not.

Polling only runs while the app is in the foreground. Expo Go cannot run background tasks or
receive push notifications, so sirens only buzz while the app is open. Telegram channels can be
unreliable or partisan; treat them as early signals and check them against the news sources.

Not reachable without keys or from outside Israel (so not included): oref.org.il (geo-blocked),
ACLED, ReliefWeb (needs an approved app name), Reddit, Bluesky search, X.

## Code

- `src/app/`: Expo Router screens (`(tabs)/index`, `alerts`, `map`, `sources`).
- `src/lib/sources.ts`: built-in source list. `parsers.ts`: RSS/RDF/Atom, Telegram, GDELT, Tzeva Adom.
- `src/lib/classify.ts`: war-keyword filter, region and severity tagging.
- `src/lib/merge.ts`: dedupe and corroboration. `poller.ts`: polling schedule. `store.ts`: zustand state,
  settings persisted in AsyncStorage.

Run `scripts/check.sh` after changes (typecheck, lint, tests).
