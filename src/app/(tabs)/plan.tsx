import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AirportField } from '@/components/airport-field';
import { BudgetScale } from '@/components/budget-scale';
import { DateField, DateRangeField } from '@/components/date-picker';
import { TripMap } from '@/components/map/trip-map';
import { AREA_COLORS } from '@/components/map/types';
import { PlaceRow, TourCard } from '@/components/place-ui';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { tripHref } from '@/components/trip-card';
import { Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { useGroupPlan } from '@/data/use-group';
import { blendedInterests } from '@/lib/group';
import { useTheme } from '@/hooks/use-theme';
import { FEATURED } from '@/data/featured';
import { SAMPLE_CITIES } from '@/integrations/sample/build';
import { excursions, lodging, places, type PlaceCategory, type PlaceResult } from '@/integrations';
import { type DailyWeather, getDailyWeather, skyLabel, toF } from '@/integrations/weather';
import { type Budget, BUDGET_NAME, budgetRange, budgetSign, loadBudget, saveBudget } from '@/lib/budget';
import { daysBetween, MAX_TRIP_DAYS } from '@/lib/calendar';
import { addDays, isIsoDate } from '@/lib/dates';
import { formatMoney } from '@/lib/costs';
import { type Airport, airportKm, findAirport, nearestAirport, searchAirports } from '@/lib/flights';
import { type Area, centroid, inAnyArea } from '@/lib/geo';
import { homeTravelSummary } from '@/lib/home-travel';
import { fitDays, legDaysLabel, legOfDay, legRanges, moveItem, splitDays } from '@/lib/legs';
import { rankLodging } from '@/lib/lodging';
import { ANCHOR_KINDS, anchorLabel, datesAround } from '@/lib/anchor';
import { type Proposal, proposeItineraries, type TripLeg } from '@/lib/propose';
import { buildStartPins, type Destination, loadLastView, saveLastView, searchDestinations } from '@/lib/start-map';
import { uuid } from '@/lib/trip-ops';
import type { AnchorKind, Day, Interest, LatLng, TripAnchor } from '@/lib/types';
import { applyRainSwap } from '@/lib/weather-advice';

const INTERESTS: Interest[] = [
  'history',
  'outdoors',
  'museums',
  'culinary',
  'nightlife',
  'art',
  'shopping',
  'relaxation',
];

/** Filters for the "Explore the area" list. */
const GROUPS: { id: string; label: string; cats: PlaceCategory[] }[] = [
  { id: 'all', label: 'All', cats: [] },
  { id: 'food', label: 'Food', cats: ['restaurant', 'cafe', 'market'] },
  { id: 'drinks', label: 'Drinks', cats: ['bar'] },
  { id: 'sights', label: 'Sights', cats: ['sight', 'museum'] },
  { id: 'outdoors', label: 'Outdoors', cats: ['park'] },
];

const LIST_LIMIT = 6;

const SOURCE_LABEL: Record<Proposal['source'], string> = {
  event: 'Event trip',
  trending: 'Trending',
  forked: 'Most forked',
  'top-rated': 'Top rated',
  excursions: 'Tours and activities',
};

/** An area drawn on the map. With two or more, each is a leg of the trip with its own days. */
type PlanArea = Area & { days: number };

const legColor = (i: number) => AREA_COLORS[i % AREA_COLORS.length];

/** A name for a drawn area: the city of its airport when one is close, else "Area n". */
function areaName(points: LatLng[], n: number): string {
  const c = centroid(points);
  const a = nearestAirport(c);
  return airportKm(a.location, c) < 80 ? a.city : `Area ${n}`;
}

/** City guide pins on the starting map; featured trips use the brand color. */
const SAMPLE_COLOR = AREA_COLORS[2];

const SKY_EMOJI: Record<DailyWeather['sky'], string> = { clear: '☀️', cloudy: '⛅', rain: '🌧️', storm: '⛈️', snow: '❄️' };

export default function PlanScreen() {
  const theme = useTheme();
  const store = useTrips();
  const me = store.me;

  const [areas, setAreas] = useState<PlanArea[]>([]);
  const [draft, setDraft] = useState<LatLng[] | null>(null);
  const [startDate, setStartDate] = useState(addDays(new Date().toISOString().slice(0, 10), 30));
  const [dayCount, setDayCount] = useState(3);
  const [leaveFrom, setLeaveFrom] = useState<Airport | null>(null);
  const [returnTo, setReturnTo] = useState<Airport | null>(null);
  const [returnElsewhere, setReturnElsewhere] = useState(false);
  const [weather, setWeather] = useState<DailyWeather[]>([]);
  // With two or more areas, the trip's length is the legs' days added up.
  const legsOn = areas.length >= 2;
  const totalDays = legsOn ? areas.reduce((n, a) => n + a.days, 0) : dayCount;
  const endDate = addDays(startDate, totalDays - 1);
  const [interests, setInterests] = useState<Interest[]>(me.interests);
  const [budget, setBudget] = useState<Budget>(loadBudget);
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nearby, setNearby] = useState<PlaceResult[]>([]);
  const [tours, setTours] = useState<PlaceResult[]>([]);
  const [group, setGroup] = useState('all');
  const [showAll, setShowAll] = useState(false);

  // "What's this trip built around?": a fixed event the plan grows around.
  const [eventKind, setEventKind] = useState<AnchorKind | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(addDays(new Date().toISOString().slice(0, 10), 60));
  const [eventTime, setEventTime] = useState('');
  const [eventArea, setEventArea] = useState('');
  const [eventPin, setEventPin] = useState<LatLng | null>(null);
  const [placingPin, setPlacingPin] = useState(false);
  const [eventPrivate, setEventPrivate] = useState(true);
  const [daysBefore, setDaysBefore] = useState(2);
  const [daysAfter, setDaysAfter] = useState(2);

  // The starting map: pins for featured trips and sample cities, a "Where to?" search,
  // and the last planned area for people coming back.
  const startPins = useMemo(
    () =>
      buildStartPins(
        FEATURED.flatMap((f) => {
          const t = store.getTrip(f.tripId);
          if (!t || !f.place) return [];
          const stops = t.days.flatMap((d) => d.stops).filter((x) => x.kind !== 'flight' && !x.homeTravel).map((x) => x.location);
          return [{ tripId: f.tripId, place: f.place, title: t.title, stops }];
        }),
        SAMPLE_CITIES,
      ),
    [store],
  );
  const [lastView] = useState(loadLastView);
  const initialView = lastView ?? startPins.map((p) => p.location);
  const [welcomeBack, setWelcomeBack] = useState(!!lastView);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchDestinations(query, startPins, searchAirports(query, 10)), [query, startPins]);
  const [picked, setPicked] = useState<Destination | null>(null);
  const [focus, setFocus] = useState<{ key: string; points: LatLng[] } | undefined>(undefined);
  // Planning a group trip: start from what everyone asked for.
  const { group: groupId } = useLocalSearchParams<{ group?: string }>();
  const groupTrip = groupId ? store.getTrip(groupId) : undefined;
  const groupOn = !!groupTrip && groupTrip.members.some((m) => m.userId === store.currentUserId);
  const { plan: groupAnswers, loaded: groupLoaded } = useGroupPlan(groupTrip, groupOn);
  const [prefilled, setPrefilled] = useState<string | null>(null);
  if (groupOn && groupLoaded && prefilled !== groupTrip.id) {
    setPrefilled(groupTrip.id);
    const blended = blendedInterests(groupAnswers.people);
    if (blended.length) setInterests(blended);
    if (groupAnswers.budget) setBudget(groupAnswers.budget);
    if (!groupTrip.roughMonth && groupTrip.days.length) {
      setStartDate(groupTrip.startDate);
      setDayCount(groupTrip.days.length);
    }
    const home = groupAnswers.mine?.home ? findAirport(groupAnswers.mine.home) : undefined;
    if (home) setLeaveFrom(home);
    setProposals(null);
  }

  function goTo(d: Destination | null) {
    setWelcomeBack(false);
    setPicked(d);
    setQuery('');
    // A new key each time, so picking the same place again still moves the map.
    setFocus((f) => ({ key: String(Number(f?.key ?? 0) + 1), points: d ? d.view : startPins.map((p) => p.location) }));
  }

  const drawing = draft !== null;
  const shown = proposals?.find((p) => p.id === selected);

  const markers = useMemo(() => {
    if (!shown) return [];
    const spans = shown.legs?.map((l) => l.last - l.first + 1);
    return shown.days.flatMap((d, di) =>
      d.stops.map((s) => ({ s, color: spans ? legColor(legOfDay(spans, di)) : undefined })),
    ).map(({ s, color }, i) => ({ id: s.id, location: s.location, label: String(i + 1), title: s.title, ...(color ? { color } : {}) }));
  }, [shown]);
  // Before there's a plan, number the legs on the map.
  const legPins = legsOn && !shown
    ? areas.map((a, i) => ({ id: `leg-${a.id}`, location: centroid(a.points), label: String(i + 1), title: a.name, color: legColor(i) }))
    : [];
  const showPin = eventKind && eventPin && !shown;
  const startMarkers =
    !shown && !drawing && !placingPin && areas.length === 0
      ? startPins.map((p) => ({
          id: p.id,
          location: p.location,
          label: p.label,
          title: `${p.label}: ${p.detail}`,
          color: p.kind === 'featured' ? theme.tint : SAMPLE_COLOR,
          variant: 'place' as const,
          noFit: true,
          onPress: () => goTo(p),
        }))
      : [];
  const mapMarkers = showPin
    ? [...markers, ...legPins, { id: 'event-pin', location: eventPin, label: '★', title: eventTitle || anchorLabel(eventKind) }]
    : [...markers, ...legPins, ...startMarkers];

  function finishArea() {
    if (!draft || draft.length < 3) return;
    let name = areaName(draft, areas.length + 1);
    // Two areas near the same city get told apart.
    if (areas.some((a) => a.name === name)) name = `${name} ${areas.filter((a) => a.name.startsWith(name)).length + 1}`;
    const added = { id: `area-${Date.now()}`, name, points: draft, days: 1 };
    const next = [...areas, added];
    saveLastView(next.flatMap((a) => a.points));
    setPicked(null);
    // A second area splits the trip into legs, keeping its length.
    if (next.length >= 2) {
      const split = splitDays(totalDays, next.length);
      setAreas(next.map((a, i) => ({ ...a, days: split[i] })));
    } else {
      setAreas(next);
    }
    setDraft(null);
    setProposals(null);
  }

  function removeArea(id: string) {
    const rest = areas.filter((x) => x.id !== id);
    if (rest.length >= 2) {
      const fit = fitDays(rest.map((a) => a.days), totalDays);
      setAreas(rest.map((a, i) => ({ ...a, days: fit[i] })));
    } else {
      setAreas(rest);
      setDayCount(Math.min(MAX_TRIP_DAYS, totalDays));
    }
    setProposals(null);
  }

  function changeArea(i: number, patch: Partial<PlanArea>) {
    setAreas((all) => all.map((a, n) => (n === i ? { ...a, ...patch } : a)));
    setProposals(null);
  }

  /** The event as entered, or a message saying what's missing. */
  function readAnchor(): TripAnchor | string | undefined {
    if (!eventKind) return undefined;
    if (!isIsoDate(eventDate)) return `Pick the ${anchorLabel(eventKind).toLowerCase()}’s date.`;
    if (eventTime && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(eventTime)) return 'Enter the start time as HH:MM, for example 16:00.';
    if (!eventPin) return 'Tap “Drop a pin”, then tap the map where it is.';
    return {
      id: uuid(),
      kind: eventKind,
      title: eventTitle.trim().slice(0, 120) || anchorLabel(eventKind),
      date: eventDate,
      ...(eventTime ? { startTime: eventTime.padStart(5, '0') } : {}),
      location: eventPin,
      ...(eventArea.trim() ? { area: eventArea.trim().slice(0, 80) } : {}),
      private: eventPrivate,
    };
  }

  async function suggest(budgetNow: Budget = budget) {
    const anchor = readAnchor();
    if (typeof anchor === 'string') return setError(anchor);
    // With an event and no drawn areas, look around the event.
    const zone = anchor ? [aroundPin(anchor.location)] : [];
    const useAreas = areas.length ? areas : zone;
    if (useAreas.length === 0) return setError('Draw at least one area on the map first, or add what the trip is built around.');
    if (!anchor && !isIsoDate(startDate)) return setError('Pick your trip dates.');
    if (leaveFrom === null && returnElsewhere && returnTo) return setError('Add where you’re leaving from too.');
    setError(null);
    setBusy(true);
    const span = anchor ? datesAround(anchor.date, daysBefore, daysAfter) : { startDate, dayCount: totalDays };
    const center = centroid(useAreas.flatMap((a) => a.points));
    // Legs only when the days are the traveler's own split (not grown around an event).
    const legs: TripLeg[] | undefined =
      legsOn && !anchor ? areas.map((a) => ({ name: a.name, days: a.days, center: centroid(a.points) })) : undefined;
    const names = areas.map((a) => a.name);
    const placeName =
      names.length === 1 && !/^Area \d+$/.test(names[0])
        ? names[0]
        : names.length > 1 && legs
          ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
          : undefined;
    const label = anchor && !areas.length
      ? `near your ${anchorLabel(anchor.kind).toLowerCase()}`
      : placeName
        ? `in ${placeName}`
        : useAreas.length === 1
          ? 'in your area'
          : `across ${useAreas.length} areas`;
    const dates = Array.from({ length: span.dayCount }, (_, i) => addDays(span.startDate, i));
    // Each leg's weather comes from its own spot.
    const legSpans = legs ? legRanges(legs.map((l) => l.days)) : [{ first: 1, last: dates.length }];
    const weatherFor = (i: number) => (legs ? legs[i].center : center);
    const perArea = await Promise.all(
      useAreas.map(async (a) => {
        const c = centroid(a.points);
        const [p, e] = await Promise.all([places.search('', c, interests), excursions.search('', c, interests)]);
        return { p, e };
      }),
    );
    const [legWeather, stays] = await Promise.all([
      Promise.all(legSpans.map((r, i) => getDailyWeather(weatherFor(i), dates.slice(r.first - 1, r.last)))),
      lodging.search(center),
    ]);
    const weather = legWeather.flat();
    const published = store.trips.filter((t) => t.visibility === 'public' && t.publishedAt);
    const known = published.find((t) =>
      t.days.some((d) => d.stops.some((s) => inAnyArea(s.location, useAreas))),
    );
    const result = proposeItineraries({
      areas: useAreas,
      startDate: span.startDate,
      dayCount: span.dayCount,
      ...(anchor ? { anchor } : {}),
      ...(legs ? { legs } : {}),
      ...(leaveFrom ? { home: { from: leaveFrom, to: (returnElsewhere && returnTo) || leaveFrom } } : {}),
      interests,
      budget: budgetNow,
      publishedTrips: published,
      forkCounts: store.forkCounts,
      recentForks: store.recentForks,
      lodging: rankLodging(stays, me.lodging, me.loyalty),
      places: perArea.flatMap((x, ai) =>
        x.p.map((r) => ({
          id: `${r.id}-${ai}`,
          placeId: r.id,
          title: r.name,
          location: r.location,
          tags: r.tags,
          rating: r.rating,
          ...(r.priceLevel ? { priceLevel: r.priceLevel } : {}),
          kind: ['restaurant', 'cafe', 'market', 'bar'].includes(r.category) ? ('food' as const) : ('place' as const),
          leg: ai,
        })),
      ),
      excursions: perArea.flatMap((x, ai) =>
        x.e.map((r) => ({
          id: `${r.id}-${ai}`,
          placeId: r.placeId,
          title: r.title,
          location: r.location,
          tags: r.tags,
          rating: r.rating,
          kind: 'excursion' as const,
          bookingUrl: r.bookingUrl,
          provider: r.provider,
          priceCents: r.priceCents,
          currency: r.currency,
          leg: ai,
        })),
      ),
      weather,
      areaLabel: label,
      destination: known?.destination ?? (anchor?.area || placeName || 'Your drawn area'),
      country: known?.country ?? '',
    });
    const seen = new Set<string>();
    const unique = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !seen.has(x.id) && seen.add(x.id));
    setNearby(unique(perArea.flatMap((x) => x.p)).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)));
    setTours(
      unique(perArea.flatMap((x) => x.e)).map((e) => ({
        id: e.placeId ?? e.id,
        name: e.title,
        category: 'tour' as const,
        location: e.location,
        rating: e.rating,
        reviewCount: e.reviewCount,
        tags: e.tags,
        photo: e.photo,
        priceCents: e.priceCents,
        currency: e.currency,
        durationMinutes: e.durationMinutes,
        bookingUrl: e.bookingUrl,
        provider: e.provider,
        sample: e.sample,
      })),
    );
    setGroup('all');
    setShowAll(false);
    setWeather(weather);
    setProposals(result);
    setSelected(result[0]?.id ?? null);
    setBusy(false);
  }

  /** Put a rainy day's indoor stand-in into the plan. */
  function swapForRain(proposalId: string, dayId: string, stopId: string) {
    setProposals((all) =>
      (all ?? []).map((p) => {
        if (p.id !== proposalId) return p;
        const plan = p.rainPlans?.find((r) => r.dayId === dayId);
        const sw = plan?.swaps.find((x) => x.stopId === stopId);
        if (!plan || !sw) return p;
        const rest = plan.swaps.filter((x) => x.stopId !== stopId);
        return {
          ...p,
          days: applyRainSwap(p.days, dayId, stopId, sw.alt),
          rainPlans: p.rainPlans!.flatMap((r) => (r.dayId !== dayId ? [r] : rest.length ? [{ ...r, swaps: rest }] : [])),
        };
      }),
    );
  }

  function create(p: Proposal) {
    const anchorStop = p.days.flatMap((d) => d.stops).find((s) => s.anchorId);
    const anchor = anchorStop ? readAnchor() : undefined;
    const days = p.legs ? p.days.map((d, i) => ({ ...d, title: d.title ?? legName(p, i) })) : p.days;
    if (groupOn) {
      // The group's trip gets the plan; everyone on it sees it at once.
      store.planInto(groupTrip.id, {
        ...(anchor && typeof anchor !== 'string' ? { anchor: { ...anchor, id: anchorStop!.anchorId! } } : {}),
        destination: p.destination,
        country: p.country,
        startDate: p.days[0].date,
        endDate: p.days[p.days.length - 1].date,
        days,
      });
      router.push({ pathname: '/trip/[id]', params: { id: groupTrip.id } });
      return;
    }
    const id = store.addTrip({
      ...(anchor && typeof anchor !== 'string' ? { anchor: { ...anchor, id: anchorStop!.anchorId! } } : {}),
      title: p.source === 'forked' ? `${p.title} (my version)` : p.title,
      destination: p.destination,
      country: p.country,
      coverEmoji: '🗺️',
      startDate: p.days[0].date,
      endDate: p.days[p.days.length - 1].date,
      visibility: 'private',
      forkedFromId: p.basedOnTripId,
      days,
      votes: [],
      expenses: [],
    });
    router.push({ pathname: '/trip/[id]', params: { id } });
  }

  return (
    <Screen title="Plan" subtitle="Find where you want to go, draw the parts to see, then pick dates. We'll suggest itineraries.">
      {groupOn ? (
        <Card style={[styles.groupCard, { borderColor: theme.tint, backgroundColor: theme.tintSoft }]}>
          <ThemedText type="smallBold">
            Planning {groupTrip.title} for {groupTrip.members.length} {groupTrip.members.length === 1 ? 'traveler' : 'travelers'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Interests, budget and dates come from everyone’s answers. Change anything here; the itinerary you pick goes into the group’s draft.
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/group/[id]', params: { id: groupTrip.id, step: '3' } })}>
            <ThemedText type="smallBold" themeColor="tint">‹ Back to the group</ThemedText>
          </Pressable>
        </Card>
      ) : (
        <Card style={styles.groupCard}>
          <View style={[styles.row, styles.between, styles.flush]}>
            <View style={styles.flexText}>
              <ThemedText type="smallBold">Going with friends?</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Invite them first. Everyone adds their dates and wishes, and we plan around all of you.
              </ThemedText>
            </View>
            <Button variant="secondary" label="Plan together" onPress={() => router.push('/group/new')} />
          </View>
        </Card>
      )}
      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="🔍  Where to? A city, or one of our trips"
          placeholderTextColor={theme.textSecondary}
          maxLength={60}
          accessibilityLabel="Where to?"
          returnKeyType="search"
          onSubmitEditing={() => results[0] && goTo(results[0])}
          style={[styles.input, styles.search, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
        />
        {results.length ? (
          <Card style={styles.results}>
            {results.map((r) => (
              <Pressable key={r.id} accessibilityRole="button" onPress={() => goTo(r)} style={styles.resultRow}>
                <ThemedText type="smallBold">{r.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {r.detail}
                </ThemedText>
              </Pressable>
            ))}
          </Card>
        ) : query.trim().length >= 2 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.noMatch}>
            No match yet. Try a nearby city, or move the map and draw the area.
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.mapWrap}>
        <TripMap
          initialView={initialView}
          focus={focus}
          height={340}
          areas={areas}
          draft={draft ?? []}
          markers={mapMarkers}
          showRoute={markers.length > 1}
          onPress={
            placingPin
              ? (p) => {
                  setEventPin(p);
                  setPlacingPin(false);
                  setProposals(null);
                }
              : drawing
                ? (p) => setDraft((d) => [...(d ?? []), p])
                : undefined
          }
        />
        {drawing ? (
          <View style={[styles.hint, { backgroundColor: theme.background }]}>
            <ThemedText type="small">
              Tap the map to add corners ({draft.length} so far, 3 or more needed).
            </ThemedText>
          </View>
        ) : null}
      </View>

      {startMarkers.length ? (
        picked ? (
          <Card style={styles.picked}>
            <View style={[styles.row, styles.between, styles.flush]}>
              <View style={styles.flexText}>
                <ThemedText type="smallBold">{picked.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{picked.detail}</ThemedText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to all places" onPress={() => goTo(null)} hitSlop={8}>
                <ThemedText type="small" themeColor="textSecondary">All places</ThemedText>
              </Pressable>
            </View>
            {picked.tripId ? (
              <View style={styles.row}>
                <Button
                  variant="secondary"
                  label="See the trip"
                  onPress={() => {
                    const t = store.getTrip(picked.tripId!);
                    router.push(t ? tripHref(t, store.currentUserId) : { pathname: '/trip/[id]', params: { id: picked.tripId! } });
                  }}
                />
              </View>
            ) : null}
          </Card>
        ) : welcomeBack && lastView ? (
          <View style={[styles.row, styles.between, styles.flush]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.flexText}>
              Picking up where you left off, around {nearestAirport(centroid(lastView)).city}.
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={() => goTo(null)} hitSlop={8}>
              <ThemedText type="small" themeColor="tint">See all places</ThemedText>
            </Pressable>
          </View>
        ) : (
          <View style={[styles.row, styles.wrap, styles.flush]}>
            <View style={[styles.legendDot, { backgroundColor: theme.tint }]} />
            <ThemedText type="small" themeColor="textSecondary">Featured trips</ThemedText>
            <View style={[styles.legendDot, { backgroundColor: SAMPLE_COLOR }]} />
            <ThemedText type="small" themeColor="textSecondary">City guides</ThemedText>
          </View>
        )
      ) : null}

      <View style={styles.row}>
        {drawing ? (
          <>
            <Button label="Finish area" onPress={finishArea} />
            <Button variant="secondary" label="Cancel" onPress={() => setDraft(null)} />
          </>
        ) : (
          <Button
            label={areas.length ? 'Draw another area' : picked ? `Draw an area in ${picked.label}` : 'Draw an area'}
            onPress={() => {
              setPlacingPin(false);
              setDraft([]);
            }}
          />
        )}
      </View>

      {areas.length > 0 && !(legsOn && !eventKind) ? (
        <View style={[styles.row, styles.wrap]}>
          {areas.map((a, i) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${a.name}`}
              onPress={() => removeArea(a.id)}
              style={[styles.areaChip, { borderColor: legColor(i) }]}>
              <ThemedText type="small">{a.name} ✕</ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}

      <SectionTitle>Built around something fixed?</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary" style={styles.flush}>
        Optional. A wedding, a concert or a game at a set date and place: the rest of the trip fills in around it.
      </ThemedText>
      <View style={[styles.row, styles.wrap, styles.flush]}>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: !eventKind }} onPress={() => setEventKind(null)}>
          <Pill label="Nothing fixed" tone={eventKind ? 'neutral' : 'tint'} />
        </Pressable>
        {ANCHOR_KINDS.map((k) => (
          <Pressable
            key={k.kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: eventKind === k.kind }}
            onPress={() => {
              setEventKind(k.kind);
              setProposals(null);
            }}>
            <Pill label={`${k.emoji} ${k.label}`} tone={eventKind === k.kind ? 'tint' : 'neutral'} />
          </Pressable>
        ))}
      </View>
      {eventKind ? (
        <Card style={styles.eventCard}>
          <TextInput
            value={eventTitle}
            onChangeText={setEventTitle}
            placeholder={`Name, e.g. ${eventKind === 'wedding' ? 'Sam and Alex’s wedding' : 'what it is'}`}
            placeholderTextColor={theme.textSecondary}
            maxLength={120}
            accessibilityLabel="Event name"
            style={[styles.input, styles.wide, { color: theme.text, borderColor: theme.border }]}
          />
          <DateField
            label={`${anchorLabel(eventKind)} date`}
            value={eventDate}
            onChange={(d) => {
              setEventDate(d);
              setProposals(null);
            }}
          />
          <View style={[styles.row, styles.between]}>
            <ThemedText type="small">Starts at</ThemedText>
            <TextInput
              value={eventTime}
              onChangeText={setEventTime}
              placeholder="HH:MM"
              placeholderTextColor={theme.textSecondary}
              inputMode="numeric"
              accessibilityLabel="Event start time"
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
            />
          </View>
          <TextInput
            value={eventArea}
            onChangeText={setEventArea}
            placeholder="Town or area, e.g. Lake Como, Italy"
            placeholderTextColor={theme.textSecondary}
            maxLength={80}
            accessibilityLabel="Event town or area"
            style={[styles.input, styles.wide, { color: theme.text, borderColor: theme.border }]}
          />
          <View style={[styles.row, styles.between]}>
            <ThemedText type="small" style={styles.flexText}>
              {placingPin ? 'Tap the map where it is.' : eventPin ? 'Pinned on the map ★' : 'Where is it?'}
            </ThemedText>
            <Button
              variant="secondary"
              label={eventPin ? 'Move pin' : 'Drop a pin'}
              onPress={() => {
                setDraft(null);
                setPlacingPin(true);
              }}
            />
          </View>
          <View style={[styles.row, styles.between]}>
            <ThemedText type="small">Days before</ThemedText>
            <View style={styles.row}>
              <Stepper label="−" name="Fewer days before" onPress={() => setDaysBefore((n) => Math.max(0, n - 1))} />
              <ThemedText type="smallBold" style={styles.count}>{daysBefore}</ThemedText>
              <Stepper label="+" name="More days before" onPress={() => setDaysBefore((n) => Math.min(10, n + 1))} />
            </View>
          </View>
          <View style={[styles.row, styles.between]}>
            <ThemedText type="small">Days after</ThemedText>
            <View style={styles.row}>
              <Stepper label="−" name="Fewer days after" onPress={() => setDaysAfter((n) => Math.max(0, n - 1))} />
              <ThemedText type="smallBold" style={styles.count}>{daysAfter}</ThemedText>
              <Stepper label="+" name="More days after" onPress={() => setDaysAfter((n) => Math.min(10, n + 1))} />
            </View>
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: eventPrivate }}
            onPress={() => setEventPrivate((v) => !v)}
            style={[styles.row, styles.between]}>
            <ThemedText type="small" style={styles.flexText}>
              Keep its name and exact place private if I share the trip
            </ThemedText>
            <Pill label={eventPrivate ? 'Private' : 'Shown'} tone={eventPrivate ? 'tint' : 'neutral'} />
          </Pressable>
          <ThemedText type="small" themeColor="textSecondary">
            It stays locked on its date and time. Suggestions fill the days around it, starting nearby. Drawing areas is optional.
          </ThemedText>
        </Card>
      ) : null}

      <SectionTitle>{eventKind ? 'Getting there' : 'When and how long'}</SectionTitle>
      <Card>
        {eventKind ? null : (
          <DateRangeField
            label="Trip dates"
            start={startDate}
            end={endDate}
            onChange={(start, end) => {
              const days = daysBetween(start, end) + 1;
              setStartDate(start);
              if (legsOn) {
                const fit = fitDays(areas.map((a) => a.days), days);
                setAreas((all) => all.map((a, i) => ({ ...a, days: fit[i] })));
              } else {
                setDayCount(days);
              }
              setProposals(null);
            }}
          />
        )}
        {legsOn && !eventKind ? (
          <View style={styles.legs}>
            <ThemedText type="small" themeColor="textSecondary">
              Your trip in {areas.length} parts, in this order
            </ThemedText>
            {areas.map((a, i) => (
              <LegRow
                key={a.id}
                index={i}
                area={a}
                range={legRanges(areas.map((x) => x.days))[i]}
                canAdd={totalDays < MAX_TRIP_DAYS}
                isFirst={i === 0}
                isLast={i === areas.length - 1}
                onRename={(name) => changeArea(i, { name })}
                onDays={(days) => changeArea(i, { days })}
                onMove={(by) => {
                  setAreas((all) => moveItem(all, i, by));
                  setProposals(null);
                }}
                onRemove={() => removeArea(a.id)}
              />
            ))}
          </View>
        ) : null}
        <AirportField
          label="Leaving from"
          value={leaveFrom}
          onChange={(a) => {
            setLeaveFrom(a);
            setProposals(null);
          }}
        />
        {returnElsewhere ? (
          <AirportField
            label="Returning to"
            value={returnTo}
            onChange={(a) => {
              setReturnTo(a);
              setProposals(null);
            }}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setReturnElsewhere((v) => !v);
            setReturnTo(null);
            setProposals(null);
          }}>
          <ThemedText type="small" style={{ color: theme.tint }}>
            {returnElsewhere ? 'Returning to the same place' : 'Returning somewhere else?'}
          </ThemedText>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary">
          Optional. Adds your flights there and back. Only people on the trip see them, even if you share it.
        </ThemedText>
      </Card>

      <SectionTitle>Interests</SectionTitle>
      <View style={[styles.row, styles.wrap]}>
        {INTERESTS.map((i) => {
          const on = interests.includes(i);
          return (
            <Pressable
              key={i}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => setInterests((all) => (on ? all.filter((x) => x !== i) : [...all, i]))}>
              <Pill label={i} tone={on ? 'tint' : 'neutral'} />
            </Pressable>
          );
        })}
      </View>

      <SectionTitle>Budget</SectionTitle>
      <BudgetScale
        value={budget}
        onChange={(b) => {
          setBudget(b);
          saveBudget(b);
          // Already showing suggestions: redo them for the new budget.
          if (proposals && !busy) void suggest(b);
        }}
      />
      <ThemedText type="small" themeColor="textSecondary" style={styles.budgetNote}>
        {budgetSign(budget)} {BUDGET_NAME[budget].toLowerCase()}: {budgetRange(budget)}, not counting flights.
      </ThemedText>

      <View style={styles.cta}>
        <ThemedText type="small" themeColor="textSecondary">
          Suggestions weigh your budget, dates, trip length, weather and interests.
        </ThemedText>
        <Button label={busy ? 'Finding itineraries…' : 'Suggest itineraries'} onPress={() => suggest()} />
        {error ? <ThemedText style={{ color: theme.warning }}>{error}</ThemedText> : null}
      </View>

      {proposals && (nearby.length > 0 || tours.length > 0) ? (
        <ExploreSection
          nearby={nearby}
          tours={tours}
          group={group}
          setGroup={(g) => {
            setGroup(g);
            setShowAll(false);
          }}
          showAll={showAll}
          onShowAll={() => setShowAll(true)}
        />
      ) : null}

      {proposals ? (
        <>
          <SectionTitle>Suggested itineraries</SectionTitle>
          {proposals.length > 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
              Best fit first. Prices are rough estimates per person, not quotes.
            </ThemedText>
          ) : null}
          {proposals.length === 0 ? (
            <ThemedText themeColor="textSecondary">Nothing found for these areas yet.</ThemedText>
          ) : null}
          {proposals.map((p, n) => (
            <Card
              key={p.id}
              style={[styles.proposal, selected === p.id && { borderColor: theme.tint, borderWidth: 1.5 }]}>
              <View style={[styles.row, styles.wrap]}>
                {n === 0 && proposals.length > 1 ? <Pill tone="success" label="Best fit" /> : null}
                <Pill tone="tint" label={SOURCE_LABEL[p.source]} />
                {p.fit ? <Pill label={budgetSign(p.fit.estimate.tier)} /> : null}
                {p.eventName ? <Pill tone="warning" label={p.eventName} /> : null}
                {p.recentForks ? <Pill label={`${p.recentForks} forks this week`} /> : null}
                {p.forks ? <Pill label={`${p.forks} forks`} /> : null}
                {p.weatherAdjusted ? <Pill tone="success" label="Rearranged for weather" /> : null}
              </View>
              <ThemedText type="smallBold">{p.title}</ThemedText>
              {p.fit ? (
                <ThemedText type="small">
                  <ThemedText type="smallBold">Why it fits: </ThemedText>
                  {p.fit.reasons.join(' · ')}
                </ThemedText>
              ) : null}
              <ThemedText type="small" themeColor="textSecondary">
                {p.blurb}
              </ThemedText>
              {homeTravelSummary(p.days) ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {homeTravelSummary(p.days)}
                </ThemedText>
              ) : null}
              {p.days.map((d, i) => {
                const leg = p.legs?.findIndex((l) => l.first === i + 1) ?? -1;
                const w = weather.find((x) => x.date === d.date);
                const rain = p.rainPlans?.find((r) => r.dayId === d.id);
                return (
                  <View key={d.id} style={styles.dayLine}>
                    {leg >= 0 && p.legs ? (
                      <View style={[styles.row, styles.legHead]}>
                        <LegBadge index={leg} />
                        <ThemedText type="smallBold">{p.legs[leg].name}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {legDaysLabel(p.legs[leg])}
                        </ThemedText>
                      </View>
                    ) : null}
                    <DayStops
                      day={d}
                      index={i}
                      weather={w}
                      onOpen={openPlace}
                    />
                    {rain ? (
                      <View style={[styles.rain, { backgroundColor: theme.warningSoft }]}>
                        <ThemedText type="small">
                          🌧️ {rain.rainChance}% chance of rain
                          {rain.source === 'typical' ? ' (typical for these dates)' : rain.source === 'estimate' ? ' (rough estimate)' : ''}.
                        </ThemedText>
                        {rain.swaps.map((sw) => (
                          <View key={sw.stopId} style={[styles.row, styles.between, styles.rainRow]}>
                            <ThemedText type="small" style={styles.flexText}>
                              Swap {sw.stopTitle} for {sw.alt.title}
                            </ThemedText>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Swap ${sw.stopTitle} for ${sw.alt.title}`}
                              onPress={() => swapForRain(p.id, d.id, sw.stopId)}>
                              <ThemedText type="smallBold" style={{ color: theme.tint }}>
                                Swap
                              </ThemedText>
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
              {p.stay ? (
                <View style={[styles.stay, { borderColor: theme.border }]}>
                  <ThemedText type="small">
                    <ThemedText type="smallBold">Stay: </ThemedText>
                    {p.stay.name} · {formatMoney(p.stay.nightlyCents)}/night · ★ {p.stay.rating}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {p.stay.reason}
                  </ThemedText>
                </View>
              ) : null}
              <View style={styles.row}>
                <Button label="Use this plan" onPress={() => create(p)} />
                <Button variant="secondary" label="Show on map" onPress={() => setSelected(p.id)} />
              </View>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

function openPlace(id: string) {
  router.push({ pathname: '/place/[id]', params: { id } });
}

function ExploreSection({
  nearby,
  tours,
  group,
  setGroup,
  showAll,
  onShowAll,
}: {
  nearby: PlaceResult[];
  tours: PlaceResult[];
  group: string;
  setGroup: (g: string) => void;
  showAll: boolean;
  onShowAll: () => void;
}) {
  const cats = GROUPS.find((g) => g.id === group)?.cats ?? [];
  const list = cats.length ? nearby.filter((p) => cats.includes(p.category)) : nearby;
  const visible = showAll ? list : list.slice(0, LIST_LIMIT);
  const sample = nearby.some((p) => p.sample) || tours.some((p) => p.sample);
  return (
    <>
      <SectionTitle>Explore the area</SectionTitle>
      {sample ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
          Preview with sample places. Real ratings will come from Google and tours from Viator.
        </ThemedText>
      ) : null}
      {tours.length > 0 ? (
        <>
          <ThemedText type="smallBold" style={styles.subhead}>
            Tours and activities
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tours}>
            {tours.map((t) => (
              <TourCard key={t.id} place={t} onPress={() => openPlace(t.id)} />
            ))}
          </ScrollView>
        </>
      ) : null}
      <View style={[styles.row, styles.wrap, styles.filters]}>
        {GROUPS.map((g) => {
          const n = g.cats.length ? nearby.filter((p) => g.cats.includes(p.category)).length : nearby.length;
          if (n === 0) return null;
          return (
            <Pressable
              key={g.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: group === g.id }}
              onPress={() => setGroup(g.id)}>
              <Pill label={`${g.label} ${n}`} tone={group === g.id ? 'tint' : 'neutral'} />
            </Pressable>
          );
        })}
      </View>
      <Card style={styles.list}>
        {visible.map((p) => (
          <PlaceRow key={p.id} place={p} onPress={() => openPlace(p.id)} />
        ))}
        {!showAll && list.length > LIST_LIMIT ? (
          <Button variant="secondary" label={`Show ${list.length - LIST_LIMIT} more`} onPress={onShowAll} />
        ) : null}
      </Card>
    </>
  );
}

/** A square about 30 km across around the event, for when no areas are drawn. */
function aroundPin(p: LatLng): Area {
  const d = 0.15;
  return {
    id: 'event-area',
    name: 'Around the event',
    points: [
      { lat: p.lat - d, lng: p.lng - d },
      { lat: p.lat - d, lng: p.lng + d },
      { lat: p.lat + d, lng: p.lng + d },
      { lat: p.lat + d, lng: p.lng - d },
    ],
  };
}

/** The leg a day belongs to, by name. */
function legName(p: Proposal, dayIndex: number): string | undefined {
  return p.legs?.find((l) => dayIndex + 1 >= l.first && dayIndex + 1 <= l.last)?.name;
}

function LegBadge({ index }: { index: number }) {
  return (
    <View style={[styles.badge, { backgroundColor: legColor(index) }]}>
      <ThemedText type="smallBold" style={styles.badgeText}>
        {index + 1}
      </ThemedText>
    </View>
  );
}

function DayStops({
  day,
  index,
  weather,
  onOpen,
}: {
  day: Day;
  index: number;
  weather?: DailyWeather;
  onOpen: (placeId: string) => void;
}) {
  const theme = useTheme();
  return (
    <ThemedText type="small">
      <ThemedText type="smallBold">Day {index + 1}</ThemedText>
      {weather ? (
        <ThemedText
          type="small"
          themeColor="textSecondary"
          accessibilityLabel={`${skyLabel[weather.sky]}, high ${toF(weather.highC)} degrees${weather.source === 'forecast' ? '' : ', typical for the date'}`}>
          {` ${SKY_EMOJI[weather.sky]} ${toF(weather.highC)}°F`}
        </ThemedText>
      ) : null}
      <ThemedText type="smallBold">: </ThemedText>
      {day.stops.length === 0 ? 'Free day' : null}
      {day.stops.map((s, n) => (
        <ThemedText key={s.id} type="small">
          {n > 0 ? ' → ' : ''}
          {s.placeId ? (
            <ThemedText type="small" style={{ color: theme.tint }} accessibilityRole="link" onPress={() => onOpen(s.placeId!)}>
              {s.title}
            </ThemedText>
          ) : (
            s.title
          )}
        </ThemedText>
      ))}
    </ThemedText>
  );
}

function LegRow({
  index,
  area,
  range,
  canAdd,
  isFirst,
  isLast,
  onRename,
  onDays,
  onMove,
  onRemove,
}: {
  index: number;
  area: PlanArea;
  range: { first: number; last: number };
  canAdd: boolean;
  isFirst: boolean;
  isLast: boolean;
  onRename: (name: string) => void;
  onDays: (days: number) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.legRow, { borderColor: theme.border }]}>
      <View style={[styles.row, styles.flush]}>
        <LegBadge index={index} />
        <TextInput
          value={area.name}
          onChangeText={(t) => onRename(t.slice(0, 40))}
          onBlur={() => !area.name.trim() && onRename(`Area ${index + 1}`)}
          accessibilityLabel={`Name of part ${index + 1}`}
          style={[styles.legName, { color: theme.text }]}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {legDaysLabel(range)}
        </ThemedText>
      </View>
      <View style={[styles.row, styles.between]}>
        <View style={styles.row}>
          <Stepper label="−" name={`Fewer days in ${area.name}`} onPress={() => onDays(Math.max(1, area.days - 1))} />
          <ThemedText type="smallBold" style={styles.legCount}>
            {area.days} {area.days === 1 ? 'day' : 'days'}
          </ThemedText>
          <Stepper label="+" name={`More days in ${area.name}`} onPress={() => canAdd && onDays(area.days + 1)} />
        </View>
        <View style={styles.row}>
          {!isFirst ? <Stepper label="↑" name={`Move ${area.name} earlier`} onPress={() => onMove(-1)} /> : null}
          {!isLast ? <Stepper label="↓" name={`Move ${area.name} later`} onPress={() => onMove(1)} /> : null}
          <Stepper label="✕" name={`Remove ${area.name}`} onPress={onRemove} />
        </View>
      </View>
    </View>
  );
}

function Stepper({ label, name, onPress }: { label: string; name?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ?? (label === '+' ? 'More days' : 'Fewer days')}
      onPress={onPress}
      style={[styles.stepper, { borderColor: theme.border }]}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  groupCard: { marginBottom: Spacing.three },
  note: { marginTop: -Spacing.two, marginBottom: Spacing.three },
  subhead: { marginBottom: Spacing.two },
  tours: { gap: Spacing.three, paddingBottom: Spacing.three },
  filters: { marginVertical: Spacing.two },
  list: { paddingVertical: 0 },
  mapWrap: { marginTop: Spacing.three },
  hint: {
    position: 'absolute',
    left: Spacing.two,
    bottom: Spacing.two,
    right: Spacing.two,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    opacity: 0.95,
  },
  searchWrap: { marginTop: Spacing.two, zIndex: 2 },
  search: { width: '100%', height: 44, borderRadius: 22, paddingHorizontal: Spacing.three, fontSize: 15 },
  results: { marginTop: Spacing.one, paddingVertical: Spacing.one, gap: 0 },
  resultRow: { paddingVertical: Spacing.two, gap: 2 },
  noMatch: { marginTop: Spacing.one, marginLeft: Spacing.two },
  picked: { marginTop: Spacing.two, gap: Spacing.one },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', marginTop: Spacing.two },
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between', marginTop: 0 },
  areaChip: { borderWidth: 2, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 2 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 130,
    fontSize: 15,
    fontFamily: 'PlusJakartaSans_500Medium',
  },
  stepper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { minWidth: 64, textAlign: 'center' },
  flush: { marginTop: 0 },
  eventCard: { marginTop: Spacing.three },
  wide: { minWidth: 0, alignSelf: 'stretch' },
  flexText: { flex: 1 },
  cta: { marginTop: Spacing.four, gap: Spacing.two },
  budgetNote: { marginTop: Spacing.one },
  stay: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, gap: 2 },
  proposal: { marginBottom: Spacing.three, borderWidth: 1, borderColor: 'transparent' },
  legs: { gap: Spacing.two },
  legRow: { borderWidth: 1, borderRadius: 14, padding: Spacing.two, gap: Spacing.one },
  legName: { flex: 1, fontSize: 15, fontFamily: 'PlusJakartaSans_700Bold', paddingVertical: 4 },
  legCount: { minWidth: 56, textAlign: 'center' },
  legHead: { marginTop: Spacing.one },
  badge: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 12, lineHeight: 16 },
  dayLine: { gap: Spacing.one },
  rain: { borderRadius: 12, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, gap: 2 },
  rainRow: { marginTop: 0 },
});
