# War Tracker

[![CI](https://github.com/connornmfinlay/war-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/connornmfinlay/war-tracker/actions/workflows/ci.yml) · [See it on my portfolio](https://connornmfinlay.github.io/projects/#war-tracker)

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
- **Map**: live event map, liveuamap style. Each report that names a known place is pinned there
  with an icon for its type (missile, drone, airstrike, shelling, explosion, naval, fighting, …),
  one marker per place with a count badge, bright when the latest report is under an hour old. Pick a
  time window (1h/6h/24h/48h) and a **war to watch** (Ukraine–Russia, Israel · Gaza,
  Israel · Iran · Iraq · Lebanon · US, Yemen · Red Sea, Sudan, Libya, Sahel · Nigeria, Ethiopia · Somalia, CAR,
  DR Congo, Myanmar, Pakistan · Afghanistan, or All wars). The picked war's button is filled in its
  colour and a "Watching" bar names it; the map then shows only that war's reports, front lines and
  town control, and only its map layers are downloaded (`src/lib/wars.ts` has each war's area).
  Wars with no located reports in the last 48 h are hidden by default; the dashed "N quiet"
  button at the end of the row shows them (dimmed) or hides them again. The panel under the map lists the located reports;
  tap one (or a marker) to zoom to that place and read its reports. Israeli siren areas are drawn as
  red circles. On the Live tab, tap a card's 📍 place name to see it on the map.
  **Front lines** (Ukraine–Russia) come from DeepStateMap: occupied territory in red, contested grey,
  crossed swords where Russian attacks are under way. Refreshed every 30 min while the app is open;
  toggle with the "Front lines" chip.
  **Town control** for 9 other wars (Yemen, Sudan, Myanmar, Mali/Sahel,
  Somalia, Ethiopia, Nigeria, CAR, Libya) comes from Wikipedia's "detailed map" modules. The base map already names
  every town, so only two kinds get a dot, coloured by the force holding it (split = contested):
  **cities** (the biggest tenth of the war's towns, larger dots) and **front-line towns** (red ring:
  contested, or near a town held by an opposing force; "near" scales with how spread out the
  war's towns are, 10–60 km). Forces on the same side, such as Somalia's federal and regional
  governments, aren't treated as a front. Both Israel wars show event symbols only, no town dots. A legend lists the forces on screen. Tap a dot for the
  town and who holds it. Refreshed every 6 h, one module at a time.
- **Regional**: Middle East press in Hebrew, Arabic, Persian and Turkish (Ynet, Maariv, Haaretz,
  An-Nahar, BBC Persian, Iran International, IRNA, Asharq Al-Awsat, Sky News Arabia, Al Jazeera
  Arabic, BBC Arabic, Al-Quds Al-Arabi, Anadolu, TRT), machine-translated to English. Filter by
  country, war-related only or all news; tap "Original" to see the source text, tap the card to read
  the full article through Google's page translator. War-related items also appear on the map.
- **Sources**: per-source on/off switches and health (items, last fetch, errors). Add any public
  Telegram channel or RSS/Atom feed.

## Sources (no API keys)

| Kind | Sources | Poll |
| --- | --- | --- |
| Sirens | Tzeva Adom (`api.tzevaadom.co.il`) | 5 s |
| Telegram OSINT | War Monitor, Clash Report, OSINTdefender, IDF, Kyiv Independent (`t.me/s/<channel>` previews) | 60 s |
| More Telegram | Liveuamap, Middle East Spectator, Al Jazeera English, GeoPolitics Watch, DD Geopolitics, Africa Intel | 2 min |
| Telegram, off by default | PressTV, Tasnim (Iranian state), Quds News (pro-Palestinian), The Cradle (pro-Axis), Intel Slava (pro-Russian): switch on in Sources | 2 min |
| Bluesky | ISW, Critical Threats, NOELREPORTS, WarTranslated, OSINTRadar, Frontier Myanmar, Mizzima, Crisis Group, The Diplomat, Reuters, AP, Al Jazeera (public AppView API, no key) | 3 min |
| News index | GDELT DOC 2.0 (thousands of outlets worldwide) | 5 min |
| RSS | BBC, Al Jazeera, Guardian, Times of Israel, Kyiv Independent, DW, France 24, NPR, UN News | 2 min |

| Town control | Wikipedia "<war> detailed map" Lua modules (CC BY-SA), `action=raw` | 6 h |
| Front lines | DeepStateMap (`deepstatemap.live/api/history/last`) | 30 min |
| Regional (translated) | 14 local-language RSS feeds, translated with Google's keyless `gtx` endpoint | 5 min |

Translation requests go one at a time, 1.5 s apart. If Google rate-limits (429 / CAPTCHA page), translation
pauses for 15 min and headlines show in the original language until it resumes.

General news feeds are filtered to war-related stories; war-specific sources are not.

On mobile data, a data saver (on by default, switch on the Sources tab) checks sources 3× less often and
the big map layers 4× less often; live sirens stay at 5 s. With the app open that's roughly 11 MB/h on
Wi-Fi and about 3–4 MB/h on mobile data.

Events, translations, sirens and map layers are cached as JSON files on the phone (`src/lib/cache.ts`,
written every 20 s when changed and when the app goes to the background), so a restart shows the last
data at once and doesn't re-translate or re-download map layers that are still fresh.

Polling only runs while the app is in the foreground. Expo Go cannot run background tasks or
receive push notifications, so sirens only buzz while the app is open. Telegram channels can be
unreliable or partisan; treat them as early signals and check them against the news sources.

Not reachable without keys or from outside Israel (so not included): oref.org.il (geo-blocked),
ACLED, ReliefWeb (needs an approved app name), Reddit (anonymous reads are blocked; needs a registered app), Bluesky
post search, X (no free read API; the Nitter/xcancel mirrors are gone).

## Code

- `src/app/`: Expo Router screens (`(tabs)/index`, `alerts`, `map`, `regional`, `sources`).
- `src/lib/sources.ts`: built-in source list. `parsers.ts`: RSS/RDF/Atom, Telegram, GDELT, Tzeva Adom.
- `src/lib/classify.ts`: war-keyword filter, region and severity tagging.
- `src/lib/frontline.ts`: DeepStateMap parser. `control.ts`: Wikipedia control-map parser. `translate.ts`: batched, throttled translation.
- `src/lib/geo.ts`: place gazetteer (~350 names) used to geolocate headlines, and event-type icons.
- `src/lib/merge.ts`: dedupe and corroboration. `poller.ts`: polling schedule. `store.ts`: zustand state,
  settings persisted in AsyncStorage.

Run `scripts/check.sh` after changes (typecheck, lint, tests).

## Related projects

- [daily-keruv](https://github.com/connornmfinlay/daily-keruv): daily habit app
- [moving-to-israel](https://github.com/connornmfinlay/moving-to-israel): planner with an AI assistant
- [Portfolio](https://connornmfinlay.github.io/) and [CV](https://connornmfinlay.github.io/cv/)
