import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { TripMap } from '@/components/map/trip-map';
import { AREA_COLORS } from '@/components/map/types';
import { PlaceRow, TourCard } from '@/components/place-ui';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { excursions, lodging, places, type PlaceCategory, type PlaceResult } from '@/integrations';
import { getDailyWeather } from '@/integrations/weather';
import { addDays, isIsoDate } from '@/lib/dates';
import { formatMoney } from '@/lib/costs';
import { type Area, centroid, inAnyArea } from '@/lib/geo';
import { rankLodging } from '@/lib/lodging';
import { ANCHOR_KINDS, anchorLabel, datesAround } from '@/lib/anchor';
import { type Proposal, proposeItineraries } from '@/lib/propose';
import { uuid } from '@/lib/trip-ops';
import type { AnchorKind, Interest, LatLng, TripAnchor } from '@/lib/types';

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

export default function PlanScreen() {
  const theme = useTheme();
  const store = useTrips();
  const me = store.me;

  const [areas, setAreas] = useState<Area[]>([]);
  const [draft, setDraft] = useState<LatLng[] | null>(null);
  const [startDate, setStartDate] = useState(addDays(new Date().toISOString().slice(0, 10), 30));
  const [dayCount, setDayCount] = useState(3);
  const [interests, setInterests] = useState<Interest[]>(me.interests);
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

  const drawing = draft !== null;
  const shown = proposals?.find((p) => p.id === selected);

  const markers = useMemo(
    () =>
      (shown?.days.flatMap((d) => d.stops) ?? []).map((s, i) => ({
        id: s.id,
        location: s.location,
        label: String(i + 1),
        title: s.title,
      })),
    [shown],
  );
  const showPin = eventKind && eventPin && !shown;
  const mapMarkers = showPin
    ? [...markers, { id: 'event-pin', location: eventPin, label: '★', title: eventTitle || anchorLabel(eventKind) }]
    : markers;

  function finishArea() {
    if (!draft || draft.length < 3) return;
    setAreas((a) => [...a, { id: `area-${Date.now()}`, name: `Area ${a.length + 1}`, points: draft }]);
    setDraft(null);
    setProposals(null);
  }

  /** The event as entered, or a message saying what's missing. */
  function readAnchor(): TripAnchor | string | undefined {
    if (!eventKind) return undefined;
    if (!isIsoDate(eventDate)) return `Enter the ${anchorLabel(eventKind).toLowerCase()}’s date as YYYY-MM-DD.`;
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

  async function suggest() {
    const anchor = readAnchor();
    if (typeof anchor === 'string') return setError(anchor);
    // With an event and no drawn areas, look around the event.
    const zone = anchor ? [aroundPin(anchor.location)] : [];
    const useAreas = areas.length ? areas : zone;
    if (useAreas.length === 0) return setError('Draw at least one area on the map first, or add what the trip is built around.');
    if (!anchor && !isIsoDate(startDate)) return setError('Enter the start date as YYYY-MM-DD.');
    setError(null);
    setBusy(true);
    const span = anchor ? datesAround(anchor.date, daysBefore, daysAfter) : { startDate, dayCount };
    const center = centroid(useAreas.flatMap((a) => a.points));
    const label = anchor && !areas.length ? `near your ${anchorLabel(anchor.kind).toLowerCase()}` : useAreas.length === 1 ? 'in your area' : `across ${useAreas.length} areas`;
    const dates = Array.from({ length: span.dayCount }, (_, i) => addDays(span.startDate, i));
    const perArea = await Promise.all(
      useAreas.map(async (a) => {
        const c = centroid(a.points);
        const [p, e] = await Promise.all([places.search('', c, interests), excursions.search('', c, interests)]);
        return { p, e };
      }),
    );
    const [weather, stays] = await Promise.all([
      getDailyWeather(center, dates),
      lodging.search(center),
    ]);
    const published = store.trips.filter((t) => t.visibility === 'public' && t.publishedAt);
    const known = published.find((t) =>
      t.days.some((d) => d.stops.some((s) => inAnyArea(s.location, useAreas))),
    );
    const result = proposeItineraries({
      areas: useAreas,
      startDate: span.startDate,
      dayCount: span.dayCount,
      ...(anchor ? { anchor } : {}),
      interests,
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
          kind: ['restaurant', 'cafe', 'market', 'bar'].includes(r.category) ? ('food' as const) : ('place' as const),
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
        })),
      ),
      weather,
      areaLabel: label,
      destination: known?.destination ?? (anchor?.area || 'Your drawn area'),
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
    setProposals(result);
    setSelected(result[0]?.id ?? null);
    setBusy(false);
  }

  function create(p: Proposal) {
    const anchorStop = p.days.flatMap((d) => d.stops).find((s) => s.anchorId);
    const anchor = anchorStop ? readAnchor() : undefined;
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
      days: p.days,
      votes: [],
      expenses: [],
    });
    router.push({ pathname: '/trip/[id]', params: { id } });
  }

  return (
    <Screen title="Plan" subtitle="Draw the places you want to go, then pick dates. We'll suggest itineraries.">
      <SectionTitle>What’s this trip built around?</SectionTitle>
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
          <View style={[styles.row, styles.between]}>
            <ThemedText type="small">Date</ThemedText>
            <TextInput
              value={eventDate}
              onChangeText={setEventDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.textSecondary}
              inputMode="numeric"
              accessibilityLabel="Event date"
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
            />
          </View>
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

      <View style={styles.mapWrap}>
        <TripMap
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
          initialCenter={{ lat: 38.72, lng: -9.14 }}
          initialZoom={10}
        />
        {drawing ? (
          <View style={[styles.hint, { backgroundColor: theme.background }]}>
            <ThemedText type="small">
              Tap the map to add corners ({draft.length} so far, 3 or more needed).
            </ThemedText>
          </View>
        ) : null}
      </View>

      <View style={styles.row}>
        {drawing ? (
          <>
            <Button label="Finish area" onPress={finishArea} />
            <Button variant="secondary" label="Cancel" onPress={() => setDraft(null)} />
          </>
        ) : (
          <Button
            label={areas.length ? 'Draw another area' : 'Draw an area'}
            onPress={() => {
              setPlacingPin(false);
              setDraft([]);
            }}
          />
        )}
      </View>

      {areas.length > 0 ? (
        <View style={[styles.row, styles.wrap]}>
          {areas.map((a, i) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${a.name}`}
              onPress={() => {
                setAreas((all) => all.filter((x) => x.id !== a.id));
                setProposals(null);
              }}
              style={[styles.areaChip, { borderColor: AREA_COLORS[i % AREA_COLORS.length] }]}>
              <ThemedText type="small">{a.name} ✕</ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {eventKind ? null : (
        <>
          <SectionTitle>When and how long</SectionTitle>
          <Card>
            <View style={[styles.row, styles.between]}>
              <ThemedText type="small">Start date</ThemedText>
              <TextInput
                id="start-date"
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={theme.textSecondary}
                inputMode="numeric"
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              />
            </View>
            <View style={[styles.row, styles.between]}>
              <ThemedText type="small">Length</ThemedText>
              <View style={styles.row}>
                <Stepper label="−" onPress={() => setDayCount((n) => Math.max(1, n - 1))} />
                <ThemedText type="smallBold" style={styles.count}>
                  {dayCount} {dayCount === 1 ? 'day' : 'days'}
                </ThemedText>
                <Stepper label="+" onPress={() => setDayCount((n) => Math.min(14, n + 1))} />
              </View>
            </View>
          </Card>
        </>
      )}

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

      <View style={styles.cta}>
        <Button label={busy ? 'Finding itineraries…' : 'Suggest itineraries'} onPress={suggest} />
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
          {proposals.length === 0 ? (
            <ThemedText themeColor="textSecondary">Nothing found for these areas yet.</ThemedText>
          ) : null}
          {proposals.map((p) => (
            <Card
              key={p.id}
              style={[styles.proposal, selected === p.id && { borderColor: theme.tint, borderWidth: 1.5 }]}>
              <View style={[styles.row, styles.wrap]}>
                <Pill tone="tint" label={SOURCE_LABEL[p.source]} />
                {p.eventName ? <Pill tone="warning" label={p.eventName} /> : null}
                {p.recentForks ? <Pill label={`${p.recentForks} forks this week`} /> : null}
                {p.forks ? <Pill label={`${p.forks} forks`} /> : null}
                {p.weatherAdjusted ? <Pill tone="success" label="Rearranged for weather" /> : null}
              </View>
              <ThemedText type="smallBold">{p.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {p.blurb}
              </ThemedText>
              {p.days.map((d, i) => (
                <ThemedText key={d.id} type="small">
                  <ThemedText type="smallBold">Day {i + 1}: </ThemedText>
                  {d.stops.length === 0 ? 'Free day' : null}
                  {d.stops.map((s, n) => (
                    <ThemedText key={s.id} type="small">
                      {n > 0 ? ' → ' : ''}
                      {s.placeId ? (
                        <ThemedText
                          type="small"
                          style={{ color: theme.tint }}
                          accessibilityRole="link"
                          onPress={() => openPlace(s.placeId!)}>
                          {s.title}
                        </ThemedText>
                      ) : (
                        s.title
                      )}
                    </ThemedText>
                  ))}
                </ThemedText>
              ))}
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
  stay: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, gap: 2 },
  proposal: { marginBottom: Spacing.three, borderWidth: 1, borderColor: 'transparent' },
});
