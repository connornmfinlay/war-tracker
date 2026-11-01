import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, LayoutAnimation, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, Polygon, type Region } from 'react-native-maps';

import { isWarRelated } from '@/lib/classify';
import { CONFLICT_MAPS, CONTROL_FORMAT, type ControlPoint, coordKey } from '@/lib/control';
import type { AreaKind } from '@/lib/frontline';
import { CATEGORY_BY_ID, type Precision } from '@/lib/geo';
import { THREATS } from '@/lib/parsers';
import { useTracker } from '@/lib/store';
import { timeAgo } from '@/lib/time';
import type { WarEvent } from '@/lib/types';
import { inWar, isQuiet, type War, WAR_BY_ID, warActivity, warAt, WARS } from '@/lib/wars';
import { EventCard } from '@/ui/EventCard';
import { LiveAlertBanner } from '@/ui/LiveAlertBanner';
import { colors } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const WINDOWS = [
  { label: '1h', ms: HOUR },
  { label: '6h', ms: 6 * HOUR },
  { label: '24h', ms: DAY },
  { label: '48h', ms: 2 * DAY },
];
const WORLD: Region = { latitude: 30, longitude: 30, latitudeDelta: 60, longitudeDelta: 80 };
const AREA_STYLE: Record<AreaKind, { fill: string; stroke: string }> = {
  occupied: { fill: 'rgba(200,40,30,0.28)', stroke: '#ff4d3a' },
  contested: { fill: 'rgba(190,170,164,0.25)', stroke: '#bcaaa4' },
};
/** Most town-control dots drawn at once; the biggest towns in view win. */
const MAX_CONTROL_DOTS = 300;
const ZOOM_BY_PRECISION: Record<Precision, number> = { 0: 10, 1: 3, 2: 0.8 };

interface PlaceGroup {
  key: string;
  name: string;
  lat: number;
  lng: number;
  precision: Precision;
  events: WarEvent[];
}

export default function WarMap() {
  const params = useLocalSearchParams<{ focus?: string }>();
  const events = useTracker((s) => s.events);
  const alerts = useTracker((s) => s.alerts);
  const cities = useTracker((s) => s.cities);
  const regional = useTracker((s) => s.regional);
  const frontline = useTracker((s) => s.frontline);
  const control = useTracker((s) => s.control);
  const frontlineOff = useTracker((s) => s.disabled.includes('deepstate'));
  const controlOff = useTracker((s) => s.disabled.includes('wikimaps'));
  const [showFront, setShowFront] = useState(true);
  const [region, setRegion] = useState<Region>(WORLD);
  const now = useNow(30_000);
  const mapRef = useRef<MapView>(null);
  const [windowMs, setWindowMs] = useState(DAY);
  const [selected, setSelected] = useState<string | null>(null);
  // The reports panel lowers while you move the map, so the map gets the room, and comes back
  // up when you tap it or pick a place.
  const [panelOpen, setPanelOpen] = useState(true);
  const panelOpenRef = useRef(true);
  const setPanel = useCallback((open: boolean) => {
    if (panelOpenRef.current === open) return;
    panelOpenRef.current = open;
    LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setPanelOpen(open);
  }, []);
  const watch = useTracker((s) => s.watchWar);
  const setWatchWar = useTracker((s) => s.setWatchWar);
  const war: War | undefined = watch === 'all' ? undefined : WAR_BY_ID[watch];

  // Front-line data is large, so it's only fetched once the map has been opened.
  useEffect(() => {
    useTracker.setState({ wantFrontline: true });
  }, []);

  // The feed links here with ?focus=<event id>; select that event's place when it changes.
  const focusEvent = params.focus ? (events[params.focus] ?? regional[params.focus]) : undefined;
  const [lastFocus, setLastFocus] = useState<string | undefined>(undefined);
  if (params.focus !== lastFocus) {
    setLastFocus(params.focus);
    if (focusEvent?.place) {
      setSelected(focusEvent.place);
      if (now - focusEvent.time > windowMs) setWindowMs(2 * DAY);
    }
  }
  useEffect(() => {
    if (focusEvent?.lat != null && focusEvent.lng != null) {
      // Opened from a report somewhere else: switch to the war it belongs to.
      if (war && !inWar(war, focusEvent.lat, focusEvent.lng)) {
        setWatchWar(warAt(focusEvent.lat, focusEvent.lng)?.id ?? 'all');
      }
      const d = ZOOM_BY_PRECISION[focusEvent.precision ?? 2];
      mapRef.current?.animateToRegion(
        { latitude: focusEvent.lat, longitude: focusEvent.lng, latitudeDelta: d, longitudeDelta: d },
        600,
      );
    }
    // Only when the link changes, not when the event object is re-merged.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.focus]);

  // Every located report in the time window, from all wars.
  const allLocated = useMemo(() => {
    // Translated regional press joins the map when it's about the fighting.
    const translated = Object.values(regional).filter((e) => isWarRelated(`${e.title}\n${e.summary ?? ''}`));
    return [...Object.values(events), ...translated].filter(
      (e) => e.kind !== 'redalert' && e.lat != null && e.lng != null && e.place,
    );
  }, [events, regional]);
  const located = useMemo(
    () => allLocated.filter((e) => now - e.time <= windowMs),
    [allLocated, now, windowMs],
  );

  // Wars with no reports at all in the last 48 h can be hidden from the war buttons.
  const hideQuiet = useTracker((s) => s.hideQuietWars);
  const setHideQuiet = useTracker((s) => s.setHideQuietWars);
  const activity = useMemo(() => warActivity(allLocated, now), [allLocated, now]);
  const quietCount = WARS.filter((w) => isQuiet(activity, w.id)).length;
  // The war being watched always keeps its button.
  const shownWars = WARS.filter((w) => !hideQuiet || !isQuiet(activity, w.id) || war?.id === w.id);

  // Report counts per war, for the war buttons.
  const warCounts = useMemo(() => {
    const c: Record<string, number> = { all: located.length };
    for (const w of WARS) c[w.id] = located.filter((e) => inWar(w, e.lat!, e.lng!)).length;
    return c;
  }, [located]);

  // One marker per named place in the watched war, newest event first.
  const groups = useMemo(() => {
    const byPlace = new Map<string, PlaceGroup>();
    for (const e of located) {
      if (!e.place || e.lat == null || e.lng == null) continue;
      if (war && !inWar(war, e.lat, e.lng)) continue;
      let g = byPlace.get(e.place);
      if (!g) {
        g = { key: e.place, name: e.place, lat: e.lat, lng: e.lng, precision: e.precision ?? 2, events: [] };
        byPlace.set(e.place, g);
      }
      g.events.push(e);
    }
    for (const g of byPlace.values()) g.events.sort((a, b) => b.time - a.time);
    return byPlace;
  }, [located, war]);

  const feed = useMemo(
    () => [...groups.values()].flatMap((g) => g.events).sort((a, b) => b.time - a.time),
    [groups],
  );
  const group = selected ? groups.get(selected) : undefined;

  // One circle per city that had a siren in the window, newest alert wins.
  const sirens = useMemo(() => {
    const seen = new Map<string, { lat: number; lng: number; name: string; time: number; threat: number }>();
    if (war && !war.sirens) return [];
    for (const a of alerts) {
      if (a.isDrill || now - a.time > windowMs) continue;
      for (const c of a.cities) {
        const info = cities[c];
        if (info && !seen.has(c)) seen.set(c, { ...info, name: info.en, time: a.time, threat: a.threat });
      }
    }
    return [...seen.entries()];
  }, [alerts, cities, now, windowMs, war]);

  // Town control dots inside the visible map area, biggest towns first.
  const controlDots = useMemo(() => {
    if (!showFront || controlOff) return [];
    const padLat = region.latitudeDelta * 0.6;
    const padLng = region.longitudeDelta * 0.6;
    const inView: ControlPoint[] = [];
    // Neighbouring wars' maps overlap (e.g. border towns).
    const seen = new Set<string>();
    // Old cached layers (every town, before cities/front lines) are skipped until refetched.
    const layers = (war ? war.control : CONFLICT_MAPS.map((m) => m.id))
      .map((id) => control[id])
      .filter((l) => l?.format === CONTROL_FORMAT);
    for (const layer of layers) {
      for (const p of layer.points) {
        const k = coordKey(p);
        if (seen.has(k)) continue;
        seen.add(k);
        if (Math.abs(p.lat - region.latitude) <= padLat && Math.abs(p.lng - region.longitude) <= padLng)
          inView.push(p);
      }
    }
    return inView.sort((a, b) => b.size - a.size).slice(0, MAX_CONTROL_DOTS);
  }, [control, region, showFront, controlOff, war]);

  // Legend: the forces holding the most towns on screen.
  const controlLegend = useMemo(() => {
    const counts = new Map<string, { color: string; n: number }>();
    for (const p of controlDots) {
      if (p.colors.length !== 1) continue;
      const c = counts.get(p.holders[0]) ?? { color: p.colors[0], n: 0 };
      c.n++;
      counts.set(p.holders[0], c);
    }
    return [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5);
  }, [controlDots]);

  const focusPlace = useCallback(
    (g: PlaceGroup) => {
      setSelected(g.key);
      setPanel(true);
      const d = ZOOM_BY_PRECISION[g.precision];
      mapRef.current?.animateToRegion(
        { latitude: g.lat, longitude: g.lng, latitudeDelta: d, longitudeDelta: d },
        500,
      );
    },
    [setPanel],
  );

  const pickWar = (id: War['id'] | 'all') => {
    setSelected(null);
    setWatchWar(id);
    if (id === 'all') return mapRef.current?.animateToRegion(WORLD, 600);
    const { lat, lng, span } = WAR_BY_ID[id].view;
    mapRef.current?.animateToRegion(
      { latitude: lat, longitude: lng, latitudeDelta: span, longitudeDelta: span * 1.2 },
      600,
    );
  };
  const showDeepState = showFront && !frontlineOff && (!war || !!war.deepstate);
  const loadingLayers =
    !!war &&
    showFront &&
    ((war.deepstate && !frontlineOff && !frontline) ||
      (!controlOff && war.control.some((id) => !control[id])));

  const renderFeedItem = useCallback(
    ({ item }: { item: WarEvent }) => (
      <FeedRow
        event={item}
        now={now}
        onPress={() => {
          const g = item.place ? groups.get(item.place) : undefined;
          if (g) focusPlace(g);
        }}
      />
    ),
    [now, groups, focusPlace],
  );
  const renderPlaceItem = useCallback(
    ({ item }: { item: WarEvent }) => <EventCard event={item} now={now} />,
    [now],
  );

  return (
    <View style={styles.screen}>
      <LiveAlertBanner />
      <View style={styles.toolbar}>
        <View style={styles.toolRow}>
          <View style={styles.segment}>
            {WINDOWS.map((w, i) => {
              const on = windowMs === w.ms;
              return (
                <Pressable
                  key={w.label}
                  onPress={() => setWindowMs(w.ms)}
                  style={[styles.segBtn, i > 0 && styles.segDivider, on && styles.segOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.segText, on && styles.segTextOn]}>{w.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flex: 1 }} />
          {!frontlineOff || !controlOff ? (
            <Pressable
              onPress={() => setShowFront((v) => !v)}
              style={[styles.layerBtn, showFront && styles.layerBtnOn]}
              accessibilityRole="switch"
              accessibilityState={{ checked: showFront }}
            >
              <MaterialCommunityIcons
                name={showFront ? 'layers' : 'layers-off-outline'}
                size={15}
                color={showFront ? AREA_STYLE.occupied.stroke : colors.muted}
              />
              <Text style={[styles.layerText, showFront && { color: colors.text }]}>Front lines</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.warScroll}
          contentContainerStyle={styles.warRow}
        >
          <WarButton
            label="All wars"
            color={colors.accent}
            count={warCounts.all}
            active={!war}
            onPress={() => pickWar('all')}
          />
          {shownWars.map((w) => (
            <WarButton
              key={w.id}
              label={w.label}
              color={w.color}
              count={warCounts[w.id] ?? 0}
              active={war?.id === w.id}
              quiet={isQuiet(activity, w.id)}
              onPress={() => pickWar(w.id)}
            />
          ))}
          {quietCount ? (
            <Pressable
              onPress={() => setHideQuiet(!hideQuiet)}
              style={styles.quietBtn}
              accessibilityRole="button"
              accessibilityLabel={hideQuiet ? `Show ${quietCount} quiet wars` : 'Hide quiet wars'}
            >
              <MaterialCommunityIcons
                name={hideQuiet ? 'eye-outline' : 'eye-off-outline'}
                size={14}
                color={colors.muted}
              />
              <Text style={styles.quietText}>{hideQuiet ? `${quietCount} quiet` : 'Hide quiet'}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
      <View style={styles.mapWrap}>
        <MapView
          ref={mapRef}
          style={styles.map}
          userInterfaceStyle="dark"
          initialRegion={WORLD}
          toolbarEnabled={false}
          moveOnMarkerPress={false}
          onRegionChangeComplete={setRegion}
          onPanDrag={() => setPanel(false)}
          onRegionChange={(_, details) => {
            if (details?.isGesture) setPanel(false);
          }}
          onPress={(e) => {
            if (e.nativeEvent.action !== 'marker-press') setSelected(null);
          }}
        >
          {showDeepState
            ? frontline?.areas.map((a, i) => (
                <Polygon
                  key={`area-${i}`}
                  coordinates={a.outer}
                  holes={a.holes.length ? a.holes : undefined}
                  fillColor={AREA_STYLE[a.kind].fill}
                  strokeColor={AREA_STYLE[a.kind].stroke}
                  strokeWidth={1.5}
                  tappable={false}
                />
              ))
            : null}
          {showDeepState
            ? frontline?.attacks.map((p, i) => (
                <IconMarker
                  key={`atk-${i}-${p.latitude}`}
                  coordinate={p}
                  title="Russian attack direction (DeepState)"
                />
              ))
            : null}
          {controlDots.map((p) => (
            <ControlDot key={`ctl-${coordKey(p)}`} point={p} />
          ))}
          {sirens.map(([key, s]) => {
            const fresh = now - s.time < HOUR;
            return (
              <Circle
                key={key}
                center={{ latitude: s.lat, longitude: s.lng }}
                radius={fresh ? 2500 : 1500}
                fillColor={fresh ? 'rgba(255,59,59,0.55)' : 'rgba(255,59,59,0.25)'}
                strokeColor={colors.critical}
                strokeWidth={1}
              />
            );
          })}
          {sirens
            .filter(([, s]) => now - s.time < HOUR)
            .map(([key, s]) => (
              <Marker
                key={`siren-${key}`}
                coordinate={{ latitude: s.lat, longitude: s.lng }}
                pinColor={colors.critical}
                title={s.name}
                description={`${THREATS[s.threat] ?? 'Alert'} · ${timeAgo(s.time, now)}`}
              />
            ))}
          {[...groups.values()].map((g) => (
            <PlaceMarker
              key={markerKey(g, now, selected)}
              group={g}
              now={now}
              selected={g.key === selected}
              onPress={focusPlace}
            />
          ))}
        </MapView>
        <View
          style={[styles.watching, styles.watchingFloat, { borderLeftColor: war?.color ?? colors.accent }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.watchingLabel}>WATCHING</Text>
            <Text style={[styles.watchingTitle, { color: war?.color ?? colors.text }]} numberOfLines={1}>
              {war ? war.label : 'All wars'}
            </Text>
            <Text style={styles.watchingSub} numberOfLines={1}>
              {war
                ? `${war.subtitle} · ${warCounts[war.id] ?? 0} reports${loadingLayers ? ' · loading map…' : ''}`
                : 'Every located report · pick a war to load its front lines and who holds which towns'}
            </Text>
          </View>
          {war ? (
            <Pressable onPress={() => pickWar('all')} hitSlop={10} style={styles.watchingClose}>
              <MaterialCommunityIcons name="close" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {showFront && (controlLegend.length || (frontline && showDeepState)) ? (
          <View style={styles.legend} pointerEvents="none">
            {controlLegend.length ? (
              <View style={styles.legendBox}>
                {controlLegend.map(([holder, c]) => (
                  <View key={holder} style={styles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: c.color }]} />
                    <Text style={styles.attrText} numberOfLines={1}>
                      {holder}
                    </Text>
                  </View>
                ))}
                <View style={styles.legendRow}>
                  <View style={[styles.legendDot, styles.legendCity]} />
                  <Text style={styles.attrText}>City</Text>
                  <View style={[styles.legendDot, styles.frontDot]} />
                  <Text style={styles.attrText}>Front-line town</Text>
                </View>
                <Text style={styles.attrSmall}>Town control: Wikipedia detailed maps (CC BY-SA)</Text>
              </View>
            ) : null}
            {frontline && showDeepState ? (
              <View style={styles.attribution}>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: AREA_STYLE.occupied.fill, borderColor: AREA_STYLE.occupied.stroke },
                  ]}
                />
                <Text style={styles.attrText}>Occupied</Text>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: AREA_STYLE.contested.fill, borderColor: AREA_STYLE.contested.stroke },
                  ]}
                />
                <Text style={styles.attrText}>Contested</Text>
                <MaterialCommunityIcons name="sword-cross" size={11} color={AREA_STYLE.occupied.stroke} />
                <Text style={styles.attrText}>
                  Attacks · DeepStateMap {frontline.updated.replace(' o ', ' ')}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={[styles.panel, panelOpen && styles.panelOpen]}>
        <Pressable onPress={() => setPanel(!panelOpen)} style={styles.handleArea} hitSlop={6}>
          <View style={styles.grabber} />
        </Pressable>
        {group ? (
          <>
            <Pressable style={styles.panelHeader} onPress={() => setPanel(!panelOpen)}>
              <Text style={styles.panelTitle} numberOfLines={1}>
                {group.name} · {group.events.length} report{group.events.length > 1 ? 's' : ''}
              </Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={10}>
                <MaterialCommunityIcons name="close" size={20} color={colors.muted} />
              </Pressable>
            </Pressable>
            {panelOpen ? (
              <FlatList data={group.events} keyExtractor={(e) => e.id} renderItem={renderPlaceItem} />
            ) : null}
          </>
        ) : (
          <>
            <Pressable style={styles.panelHeader} onPress={() => setPanel(!panelOpen)}>
              <Text style={styles.panelTitle}>
                {feed.length} located report{feed.length === 1 ? '' : 's'} · {groups.size} places
              </Text>
              <View style={styles.panelToggle}>
                <Text style={styles.panelHint}>{panelOpen ? 'Hide' : 'Show reports'}</Text>
                <MaterialCommunityIcons
                  name={panelOpen ? 'chevron-down' : 'chevron-up'}
                  size={18}
                  color={colors.muted}
                />
              </View>
            </Pressable>
            {panelOpen ? (
              <FlatList
                data={feed}
                keyExtractor={(e) => e.id}
                renderItem={renderFeedItem}
                initialNumToRender={10}
                windowSize={7}
                ListEmptyComponent={
                  <Text style={styles.empty}>
                    {war
                      ? `No located reports from ${war.label} in this time window.`
                      : 'No reports with a known location in this time window yet.'}
                  </Text>
                }
              />
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

/** Changes whenever the marker's look changes, so its bitmap snapshot is redrawn. */
function markerKey(g: PlaceGroup, now: number, selected: string | null) {
  const top = g.events[0];
  return `${g.key}|${g.events.length}|${top.category}|${now - top.time < HOUR}|${g.key === selected}`;
}

const PlaceMarker = memo(function PlaceMarker(props: {
  group: PlaceGroup;
  now: number;
  selected: boolean;
  onPress: (g: PlaceGroup) => void;
}) {
  const { group: g, now, selected, onPress } = props;
  const top = g.events[0];
  const cat = CATEGORY_BY_ID[top.category ?? 'other'];
  const fresh = now - top.time < HOUR;
  const size = g.precision === 0 ? 26 : 30;
  // Custom marker views are drawn to a bitmap; keep tracking briefly so the icon font renders.
  const [track, setTrack] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTrack(false), 1000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker
      coordinate={{ latitude: g.lat, longitude: g.lng }}
      onPress={() => onPress(g)}
      tracksViewChanges={track}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 1000 : fresh ? 500 : g.events.length}
    >
      <View style={styles.markerWrap}>
        <View
          style={[
            styles.marker,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: fresh ? cat.color : `${cat.color}99`,
              borderColor: selected ? '#fff' : fresh ? '#fff8' : '#0008',
              opacity: g.precision === 0 ? 0.8 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name={cat.icon as keyof typeof MaterialCommunityIcons.glyphMap}
            size={size * 0.58}
            color="#0b0d10"
          />
        </View>
        {g.events.length > 1 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{g.events.length > 99 ? '99+' : g.events.length}</Text>
          </View>
        ) : null}
      </View>
    </Marker>
  );
});

/** Small fixed icon marker; tracks view changes briefly so the icon font gets drawn. */
function IconMarker(props: { coordinate: { latitude: number; longitude: number }; title: string }) {
  const [track, setTrack] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTrack(false), 1000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker
      coordinate={props.coordinate}
      title={props.title}
      tracksViewChanges={track}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <View style={styles.attack}>
        <MaterialCommunityIcons name="sword-cross" size={12} color="#fff" />
      </View>
    </Marker>
  );
}

/** A town coloured by who holds it; split in two when contested. */
const ControlDot = memo(function ControlDot({ point: p }: { point: ControlPoint }) {
  const [track, setTrack] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTrack(false), 1000);
    return () => clearTimeout(t);
  }, []);
  // Cities are big dots; front-line towns get a red ring, so the front reads as a line of rings.
  const size = p.major ? 14 : 10;
  const contested = p.colors.length > 1;
  const status = contested ? `Contested: ${p.holders.join(' vs ')}` : `Held by ${p.holders[0]}`;
  return (
    <Marker
      coordinate={{ latitude: p.lat, longitude: p.lng }}
      title={p.name}
      description={p.front ? `${status} · front line` : status}
      tracksViewChanges={track}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={-1}
    >
      <View
        style={[
          styles.dot,
          { width: size, height: size, borderRadius: size / 2 },
          p.front && styles.frontDot,
        ]}
      >
        {p.colors.map((c, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: c }} />
        ))}
      </View>
    </Marker>
  );
});

const FeedRow = memo(function FeedRow(props: { event: WarEvent; now: number; onPress: () => void }) {
  const { event: e, now, onPress } = props;
  const cat = CATEGORY_BY_ID[e.category ?? 'other'];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <View style={[styles.rowIcon, { backgroundColor: cat.color }]}>
        <MaterialCommunityIcons
          name={cat.icon as keyof typeof MaterialCommunityIcons.glyphMap}
          size={15}
          color="#0b0d10"
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {e.title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {e.place} · {e.sourceName} · {timeAgo(e.time, now)}
        </Text>
      </View>
      {e.url ? (
        <Pressable onPress={() => WebBrowser.openBrowserAsync(e.url!)} hitSlop={8}>
          <MaterialCommunityIcons name="open-in-new" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
});

/** A war to watch: filled in its colour when picked, with a count of reports. */
function WarButton(props: {
  label: string;
  color: string;
  count: number;
  active: boolean;
  /** No reports in 48 h: drawn dimmed when shown. */
  quiet?: boolean;
  onPress: () => void;
}) {
  const { label, color, count, active, quiet, onPress } = props;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.war,
        active ? { backgroundColor: color, borderColor: color } : { borderColor: `${color}66` },
        quiet && !active && styles.warQuiet,
      ]}
    >
      {active ? (
        <MaterialCommunityIcons name="eye" size={14} color="#0b0d10" />
      ) : (
        <View style={[styles.warDot, { backgroundColor: color }]} />
      )}
      <Text style={[styles.warText, { color: active ? '#0b0d10' : colors.text }]}>{label}</Text>
      <Text style={[styles.warCount, { color: active ? '#0b0d10' : colors.muted }]}>{count}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  toolbar: {
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  toolRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  segment: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  segBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  segDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  segTextOn: { color: '#0b0d10' },
  layerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  layerBtnOn: { borderColor: '#ff4d3a88', backgroundColor: '#ff4d3a1a' },
  layerText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  warScroll: { flexGrow: 0 },
  warRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 },
  war: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  warQuiet: { opacity: 0.45, borderStyle: 'dashed' },
  quietBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  quietText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  warDot: { width: 9, height: 9, borderRadius: 5 },
  warText: { fontSize: 13, fontWeight: '700' },
  warCount: { fontSize: 12, fontWeight: '600' },
  watching: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.card,
    borderRadius: 8,
    borderLeftWidth: 4,
  },
  watchingLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  watchingTitle: { fontSize: 16, fontWeight: '800' },
  watchingSub: { color: colors.muted, fontSize: 11 },
  watchingClose: { padding: 4 },
  watchingFloat: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    marginHorizontal: 0,
    marginBottom: 0,
    backgroundColor: 'rgba(21,25,31,0.92)',
  },
  handleArea: { alignItems: 'center', paddingTop: 6 },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border },
  panelToggle: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  mapWrap: { flex: 1 },
  map: { flex: 1 },
  legend: { position: 'absolute', left: 8, bottom: 8, right: 8, gap: 4, alignItems: 'flex-start' },
  legendBox: {
    backgroundColor: 'rgba(11,13,16,0.8)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 2,
    maxWidth: '85%',
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 0.5, borderColor: '#fff8' },
  attrSmall: { color: colors.muted, fontSize: 9, marginTop: 1 },
  frontDot: { borderWidth: 2, borderColor: '#ff4d3a' },
  legendCity: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#9a9a9a' },
  dot: { flexDirection: 'row', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)' },
  attribution: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(11,13,16,0.8)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  attrText: { color: colors.muted, fontSize: 10, marginRight: 4 },
  swatch: { width: 10, height: 10, borderWidth: 1, borderRadius: 2 },
  attack: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#c62828',
    borderWidth: 1,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerWrap: { padding: 4 },
  marker: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.text, fontSize: 9, fontWeight: '800' },
  panelOpen: { height: '40%' },
  panel: { backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  panelTitle: { color: colors.text, fontWeight: '700', fontSize: 13, flex: 1 },
  panelHint: { color: colors.muted, fontSize: 11 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: colors.text, fontSize: 13, lineHeight: 17 },
  rowMeta: { color: colors.muted, fontSize: 11 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 24, paddingHorizontal: 24 },
});
