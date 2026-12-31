/**
 * One map for a whole trip: every day's stops in that day's color, with day chips
 * to focus on one day. Tapping a pin scrolls the itinerary to that stop.
 * On a laptop it sits beside the itinerary and follows the day being read.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useScrollTo, useWideLayout, type ViewRef } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dayOfStop, mapDays } from '@/lib/trip-map';
import type { Trip } from '@/lib/types';

import { TripMap } from './trip-map';
import type { MapMarker } from './types';

export type TripMapNav = ReturnType<typeof useTripMapNav>;

/** Shared state between the trip map and the itinerary: the day in focus, and scrolling between them. */
export function useTripMapNav(trip: Trip) {
  const wide = useWideLayout();
  // The page's scroller lives inside the screen, below where this hook runs, so the map hands it over.
  const scroller = useRef<ReturnType<typeof useScrollTo>>(() => {});
  const scrollTo: ReturnType<typeof useScrollTo> = (node, offset) => scroller.current(node, offset);
  const [day, setDay] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const days = useRef(new Map<string, ViewRef>());
  const stops = useRef(new Map<string, ViewRef>());
  const map = useRef<ViewRef | null>(null);
  // While a pick scrolls the page, don't let the scroll change the day back.
  const lockedUntil = useRef(0);
  const dayIds = trip.days.map((d) => d.id).join('|');
  const pinnedDays = useMemo(() => new Set(mapDays(trip).filter((d) => d.stops.length).map((d) => d.dayId)), [trip]);

  // On a laptop the map follows the day being read: the last day whose heading is above a line a third of the way down.
  useEffect(() => {
    if (!wide || typeof document === 'undefined') return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (Date.now() < lockedUntil.current) return;
        const line = window.innerHeight * 0.35;
        let current: string | null = null;
        for (const id of dayIds.split('|')) {
          const el = days.current.get(id) as unknown as HTMLElement | undefined;
          if (el && el.getBoundingClientRect().top <= line) current = id;
        }
        setDay(current);
      });
    };
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      cancelAnimationFrame(frame);
    };
  }, [wide, dayIds]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [flash]);

  const lock = () => (lockedUntil.current = Date.now() + 1000);

  return {
    day,
    flash,
    wide,
    /** Focus the map on a day (or all days). On a laptop, also scroll the itinerary to it. */
    pickDay: (id: string | null) => {
      lock();
      setDay(id);
      if (wide && id) scrollTo(days.current.get(id) ?? null);
    },
    /** Jump from a pin to its stop in the itinerary, and highlight it for a moment. */
    pickStop: (id: string) => {
      lock();
      setDay(dayOfStop(trip, id) ?? null);
      scrollTo(stops.current.get(id) ?? null, 80);
      setFlash(id);
    },
    /** From a day in the list back up to the map, focused on that day (phones; on a laptop the map is always in view). */
    showDay: (id: string) => {
      lock();
      setDay(id);
      scrollTo(map.current);
    },
    dayNode: useCallback((id: string) => (node: ViewRef | null) => {
      if (node) days.current.set(id, node);
      else days.current.delete(id);
    }, []),
    stopNode: useCallback((id: string) => (node: ViewRef | null) => {
      if (node) stops.current.set(id, node);
      else stops.current.delete(id);
    }, []),
    /** Ref for the map's box, so "See on map" can scroll back to it. */
    mapNode: useCallback((node: ViewRef | null) => {
      map.current = node;
    }, []),
    /** The map hands over the page's scroller, which lives below where this hook runs. */
    setScroller: useCallback((fn: ReturnType<typeof useScrollTo>) => {
      scroller.current = fn;
    }, []),
    /** Whether a day has anything on the map (a day of only flights doesn't). */
    onMap: (dayId: string) => pinnedDays.has(dayId),
  };
}

export function TripOverviewMap({
  trip,
  nav,
  me,
  height = 260,
}: {
  trip: Trip;
  nav: TripMapNav;
  /** Dims the stops this traveler is skipping. */
  me?: string;
  height?: number;
}) {
  const scrollTo = useScrollTo();
  const { setScroller, mapNode, pickDay, wide } = nav;
  useEffect(() => setScroller(scrollTo), [setScroller, scrollTo]);
  const days = useMemo(() => mapDays(trip), [trip]);
  const selected = nav.day;
  const { pickStop } = nav;

  const markers = useMemo<MapMarker[]>(
    () =>
      days.flatMap((d) =>
        d.stops.map(({ stop, n }) => {
          const other = selected !== null && d.dayId !== selected;
          return {
            id: stop.id,
            location: stop.location,
            label: String(n),
            title: `Day ${d.index + 1}, stop ${n}: ${stop.title}`,
            color: d.color,
            muted: other || stop.outcome?.status === 'skipped' || (!!me && stop.skippedBy.includes(me)),
            noFit: other,
            onPress: () => pickStop(stop.id),
          };
        }),
      )
        // The day in focus goes last, so its pins sit on top of other days' pins at the same spot.
        .sort((a, b) => Number(!!b.noFit) - Number(!!a.noFit)),
    // pickStop only reads refs and setters, so a new one each render doesn't need new pins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, selected, me],
  );
  const routes = useMemo(
    () =>
      days.map((d) => ({
        id: d.dayId,
        color: d.color,
        points: d.stops.filter((s) => s.stop.outcome?.status !== 'skipped').map((s) => s.stop.location),
        faint: selected !== null && d.dayId !== selected,
      })),
    [days, selected],
  );

  if (!markers.length) return null;
  // Days with something to pin; a travel day with only flights gets no chip.
  const pinned = days.filter((d) => d.stops.length);
  const showChips = pinned.length > 1;

  return (
    <View ref={mapNode} style={styles.wrap}>
      {showChips ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="All days" active={selected === null} onPress={() => pickDay(null)} />
          {pinned.map((d) => (
            <Chip
              key={d.dayId}
              label={`Day ${d.index + 1}`}
              color={d.color}
              active={selected === d.dayId}
              onPress={() => pickDay(selected === d.dayId && !wide ? null : d.dayId)}
            />
          ))}
        </ScrollView>
      ) : null}
      <TripMap height={height} markers={markers} routes={routes} />
      <ThemedText type="small" themeColor="textSecondary">
        Tap a pin to jump to that stop.
      </ThemedText>
    </View>
  );
}

function Chip({ label, color, active, onPress }: { label: string; color?: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? theme.text : theme.backgroundElement,
          borderColor: active ? theme.text : theme.border,
        },
      ]}>
      {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <ThemedText type="smallBold" style={{ color: active ? theme.background : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  chips: { gap: Spacing.two, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
