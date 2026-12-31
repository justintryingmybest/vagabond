/**
 * "Make it yours": fork a public trip with your own dates and stops. Works
 * without an account: a visitor's copy is kept on their device and moves into
 * their account when they sign up.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { FlightEditor } from '@/components/flight-editor';
import { LengthSlider } from '@/components/length-slider';
import { Screen } from '@/components/screen';
import { DateField } from '@/components/date-picker';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePublicTrip } from '@/data/public-trip';
import { cityFor, samplePlacesNear } from '@/integrations/sample/build';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { anchorEmoji, anchorLabel, anchorWarnings, eventDate } from '@/lib/anchor';
import { isIsoDate, nextOccurrence } from '@/lib/dates';
import { formatTotal, travelCosts, tripCost } from '@/lib/prices';
import { extend, extendAfter, lengthCap } from '@/lib/extend';
import { checkFlight, flightJourneys, flightStop, tripCenter, type MyFlight } from '@/lib/flights';
import { Blurb } from '@/components/review-ui';
import { condense, reviewCounts, starText, takeOf, verdictLabel, type CondensePlan } from '@/lib/review';
import { followReality, hasOutcomes, outcomeCounts, withoutOutcomes } from '@/lib/outcome';
import { forkTrip, uuid, type AddedStop, type ForkOptions } from '@/lib/trip-ops';
import type { Trip } from '@/lib/types';

/** A flight the traveler is typing in: either replacing one of the author's journeys or added. */
type Draft = MyFlight & { key: string; dayId: string; journeyId?: string };

export default function ForkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const page = usePublicTrip(id);
  // When the travelers marked what they really did, a fork follows that unless asked for the original plan.
  const [asPlanned, setAsPlanned] = useState(false);

  if (page.state === 'loading') {
    return (
      <Screen inTabs={false} title="Loading trip…">
        <ActivityIndicator />
      </Screen>
    );
  }
  if (page.state === 'missing') {
    return (
      <Screen inTabs={false} title="Trip not found">
        <ThemedText themeColor="textSecondary">This trip isn’t public, or its link has changed.</ThemedText>
      </Screen>
    );
  }

  const marked = hasOutcomes(page.trip);
  const trip = !marked ? page.trip : asPlanned ? withoutOutcomes(page.trip) : followReality(page.trip);
  return (
    <MakeItYours
      key={asPlanned ? 'plan' : 'real'}
      trip={trip}
      authorName={page.author.name}
      reality={marked ? <RealityChoice trip={page.trip} authorName={page.author.name} asPlanned={asPlanned} onChange={setAsPlanned} /> : null}
    />
  );
}

/** Copy what the travelers really did, or the plan they started with. */
function RealityChoice({
  trip,
  authorName,
  asPlanned,
  onChange,
}: {
  trip: Trip;
  authorName: string;
  asPlanned: boolean;
  onChange: (v: boolean) => void;
}) {
  const n = outcomeCounts(trip);
  const changes = [n.skipped ? `skipped ${n.skipped}` : '', n.swapped ? `swapped ${n.swapped}` : ''].filter(Boolean).join(' and ');
  if (!changes) return null;
  return (
    <Card style={styles.gapBottom}>
      <ThemedText type="small">
        {asPlanned
          ? `Copying ${authorName}’s original plan, from before they ${changes} of its stops.`
          : `Copying what ${authorName} really did: they ${changes} of the planned stops, so yours starts from the real trip.`}
      </ThemedText>
      <TextAction label={asPlanned ? 'Use what they really did' : 'Use their original plan instead'} onPress={() => onChange(!asPlanned)} />
    </Card>
  );
}

function MakeItYours({ trip, authorName, reality }: { trip: Trip; authorName: string; reality?: ReactNode }) {
  const store = useTrips();
  const theme = useTheme();
  const [title, setTitle] = useState(`${trip.title} (my version)`);
  // Past trips start on the same dates in the next year they're still ahead, so a fork never lands in the past.
  const [startDate, setStartDate] = useState(() => nextOccurrence(trip.startDate));
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const anchor = trip.anchor;
  // Most people forking a trip built around someone's wedding aren't going to it, so plan without it unless they say so.
  const [keepAnchor, setKeepAnchor] = useState(false);
  const [anchorDate, setAnchorDate] = useState(anchor ? nextOccurrence(anchor.date) : '');
  const [anchorTitle, setAnchorTitle] = useState('');
  const keeping = !!anchor && keepAnchor;
  // Without the event, its stops are left out like any skipped stop.
  const isDropped = (stopId: string, anchorId?: string) => dropped.has(stopId) || (!!anchor && !keepAnchor && anchorId === anchor.id);
  const isEventDay = (date: string) => keeping && date === anchor!.date;
  const toggle = (stopId: string) =>
    setDropped((d) => {
      const next = new Set(d);
      if (next.has(stopId)) next.delete(stopId);
      else next.add(stopId);
      return next;
    });
  const [droppedDays, setDroppedDays] = useState<Set<string>>(new Set());
  const toggleDay = (dayId: string) =>
    setDroppedDays((d) => {
      const next = new Set(d);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  const journeys = useMemo(() => flightJourneys(trip), [trip]);
  const [mine, setMine] = useState<Draft[]>([]);
  const editDraft = (key: string, patch: Partial<Draft>) =>
    setMine((m) => m.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const removeDraft = (key: string) => setMine((m) => m.filter((d) => d.key !== key));
  /** Author's flight stops that one of your flights takes the place of. */
  const replaced = new Set(
    mine.flatMap((d) => journeys.find((j) => j.id === d.journeyId)?.stopIds ?? []),
  );
  const flightDays = new Set(mine.map((d) => d.dayId));
  // A day counts as skipped when it's switched off, or none of its stops are kept and none of your flights land on it.
  const skippedDays = trip.days
    .filter((d) => !isEventDay(d.date))
    .filter(
      (d) =>
        droppedDays.has(d.id) ||
        (!flightDays.has(d.id) && d.stops.length > 0 && d.stops.every((s) => isDropped(s.id, s.anchorId) || replaced.has(s.id))),
    )
    .map((d) => d.id);
  const dayChoices = trip.days
    .map((d, i) => ({ id: d.id, label: `Day ${i + 1}`, i }))
    .filter((d) => !droppedDays.has(d.id))
    .map(({ id, label }) => ({ id, label }));
  const swapInMine = (j: (typeof journeys)[number]) => {
    setDropped((d) => {
      const next = new Set(d);
      for (const id of j.stopIds) next.delete(id);
      return next;
    });
    setMine((m) => [...m, { key: uuid(), journeyId: j.id, dayId: j.dayId, from: j.from ?? '', to: j.to ?? '' }]);
  };
  const dropJourney = (j: (typeof journeys)[number], drop: boolean) =>
    setDropped((d) => {
      const next = new Set(d);
      for (const id of j.stopIds) {
        if (drop) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const addFlight = () =>
    setMine((m) => [...m, { key: uuid(), dayId: dayChoices[0]?.id ?? trip.days[0].id, from: '', to: '' }]);
  // Trip length: shorter keeps the travelers' must dos (condense), longer adds suggested days (extend).
  const [suggested, setSuggested] = useState<{ length: number; plan: CondensePlan } | null>(null);
  const [extra, setExtra] = useState(0);
  const eventDayId = keeping ? trip.days.find((d) => d.date === anchor!.date)?.id : undefined;
  const lockedDayIds = [...(eventDayId ? [eventDayId] : []), ...flightDays];
  const counts = useMemo(() => reviewCounts(trip), [trip]);
  const minDays = condense(trip, { days: 1, lockedDayIds }).days;
  const maxDays = lengthCap(trip.days.length);
  // Where extra days go and what fills them. Sample city guides for now; open days where there's no guide.
  const host = useMemo(() => extendAfter(trip, (at) => cityFor(at)?.name), [trip]);
  const extension = useMemo(() => {
    if (!extra || !host) return undefined;
    const candidates = host.place && host.at ? samplePlacesNear(host.at) : [];
    return extend(trip, { extra, afterDayId: host.dayId, candidates });
  }, [trip, host, extra]);
  const insertDays = (extension?.days ?? []).map((x) => ({
    ...x,
    day: { ...x.day, stops: x.day.stops.filter((st) => !dropped.has(st.id)) },
  }));
  const sliderValue = suggested ? suggested.length : trip.days.length + extra;
  const setLength = (n: number) => {
    if (n < trip.days.length) {
      setExtra(0);
      applyLength(n);
    } else {
      if (suggested) applyLength(null);
      setExtra(n - trip.days.length);
    }
  };
  /** Swap the last suggestion's skips for a new one, leaving the traveler's own choices alone. */
  const applyLength = (length: number | null) => {
    const prev = suggested?.plan;
    const plan = length ? condense(trip, { days: length, lockedDayIds }) : null;
    setDroppedDays((d) => {
      const next = new Set([...d].filter((id) => !prev?.dropDayIds.includes(id)));
      for (const id of plan?.dropDayIds ?? []) next.add(id);
      return next;
    });
    setDropped((d) => {
      const next = new Set([...d].filter((id) => !prev?.dropStopIds.includes(id)));
      for (const id of plan?.dropStopIds ?? []) next.add(id);
      return next;
    });
    setSuggested(length && plan ? { length, plan } : null);
  };
  const dayLabel = (id: string) => `Day ${trip.days.findIndex((d) => d.id === id) + 1}`;
  const kept = trip.days
    .filter((d) => !skippedDays.includes(d.id))
    .reduce((n, d) => n + d.stops.filter((s) => !isDropped(s.id, s.anchorId) && !replaced.has(s.id)).length, 0);
  const total = trip.days.reduce((n, d) => n + d.stops.length, 0);
  const addedTotal = (extension?.days ?? []).reduce((n, x) => n + x.day.stops.length, 0);
  const addedKept = insertDays.reduce((n, x) => n + x.day.stops.length, 0);
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  /** Your flights as stops for the copy, each replacing the author's journey it stands in for. */
  const addStops = (drafts: Draft[]): AddedStop[] => {
    const center = tripCenter(trip);
    return drafts.map((d) => {
      const j = journeys.find((x) => x.id === d.journeyId);
      const day = trip.days.find((x) => x.id === d.dayId);
      const fallback =
        j?.legs[0].location ?? day?.stops.find((s) => s.kind !== 'flight')?.location ?? center ?? trip.days[0].stops[0]?.location ?? { lat: 0, lng: 0 };
      return {
        dayId: d.dayId,
        stop: flightStop(d, `s-${d.key}`, store.currentUserId, center, fallback),
        ...(j ? { replaces: j.stopIds } : {}),
      };
    });
  };
  const options: ForkOptions = {
    title,
    startDate,
    dropStopIds: [...dropped],
    dropDayIds: skippedDays,
    authorName,
    ...(insertDays.length ? { insertDays } : {}),
    ...(anchor ? (keepAnchor ? { anchorDate, anchorTitle } : { dropAnchor: true }) : {}),
  };
  const datesOk = keeping ? isIsoDate(anchorDate) : isIsoDate(startDate);
  // What the new trip will look like, for its dates and any clash with the event.
  // Your flights that are filled in count too, so a late landing shows up before you create the trip.
  const preview = datesOk
    ? forkTrip(trip, 'preview', store.currentUserId, { ...options, addStops: addStops(mine.filter((d) => !checkFlight(d))) })
    : undefined;
  const previewCost = preview ? tripCost(preview, 'public', travelCosts(preview, 'public')) : undefined;
  const previewAmount = previewCost ? formatTotal(previewCost) : undefined;
  const warnings = preview && keeping ? anchorWarnings(preview).filter((w) => w.kind !== 'outside') : [];

  const create = () => {
    if (keeping && !isIsoDate(anchorDate)) return setError('Pick your event’s date.');
    if (!keeping && !isIsoDate(startDate)) return setError('Pick a start date.');
    for (const [i, d] of mine.entries()) {
      const problem = checkFlight(d);
      if (problem) return setError(`Your flight ${mine.length > 1 ? `${i + 1} ` : ''}needs a fix. ${problem}`);
    }
    const newId = store.fork(trip, { ...options, addStops: addStops(mine) });
    if (newId) router.replace({ pathname: '/trip/[id]', params: { id: newId } });
  };

  return (
    <Screen inTabs={false} title="Make it yours" subtitle={`Forked from “${trip.title}” by ${authorName}`}>
      <Stack.Screen options={{ title: 'Fork this trip' }} />

      {trip.blurb || trip.origin?.blurb ? (
        <Card style={styles.gapBottom}>
          {trip.origin?.blurb ? <Blurb text={trip.origin.blurb} by={trip.origin.authorName} origin /> : null}
          <Blurb text={trip.blurb} by={authorName} />
        </Card>
      ) : null}
      {reality}

      <SectionTitle>Your trip</SectionTitle>
      <Card>
        {keeping ? null : <DateField label="When are you going?" value={startDate} onChange={setStartDate} />}
        <ThemedText type="small" themeColor="textSecondary">
          {preview
            ? `${preview.days.length} days, ${formatRange(preview.startDate, preview.endDate)}.${skippedDays.length ? ' Skipped days are taken out and the rest move up.' : ''}`
            : keeping
              ? 'The trip moves with your event’s date, so the plan stays in order.'
              : `Every day moves with it, so the plan stays in order.`}
        </ThemedText>
        {previewCost && previewAmount ? (
          <ThemedText type="small" themeColor="textSecondary">
            {`About ${previewAmount} per person for what you keep, from the trip’s cost estimates${previewCost.unpriced ? `. ${previewCost.unpriced} stop${previewCost.unpriced > 1 ? 's have' : ' has'} no price yet` : ''}. Flights you add aren’t counted.`}
          </ThemedText>
        ) : null}
        <ThemedText type="smallBold">Name</ThemedText>
        <TextInput value={title} onChangeText={setTitle} style={inputStyle} accessibilityLabel="Trip name" />
      </Card>

      {anchor ? (
        <>
          <SectionTitle>Built around</SectionTitle>
          <Card>
            <ThemedText type="smallBold">{`${anchorEmoji(anchor.kind)} ${anchor.title}`}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`${eventDate(anchor.date)}${anchor.startTime ? ` at ${anchor.startTime}` : ''}${anchor.area ? ` · ${anchor.area}` : ''}. The trip was planned around this ${anchorLabel(anchor.kind).toLowerCase()}.`}
            </ThemedText>
            <View style={styles.choices}>
              <Choice label={`I have my own ${anchorLabel(anchor.kind).toLowerCase()}`} on={keepAnchor} onPress={() => setKeepAnchor(true)} />
              <Choice label="Plan without it" on={!keepAnchor} onPress={() => setKeepAnchor(false)} />
            </View>
            {keepAnchor ? (
              <>
                <DateField
                  label={`Your ${anchorLabel(anchor.kind).toLowerCase()}’s date`}
                  value={anchorDate}
                  onChange={setAnchorDate}
                />
                <ThemedText type="smallBold">Name it (optional)</ThemedText>
                <TextInput
                  value={anchorTitle}
                  onChangeText={setAnchorTitle}
                  placeholder={anchor.title}
                  style={inputStyle}
                  accessibilityLabel="Event name"
                />
                <ThemedText type="small" themeColor="textSecondary">
                  It stays locked on that date, and every other day keeps its place around it.
                </ThemedText>
                {warnings.map((w) => (
                  <ThemedText key={`${w.kind}-${w.stopId ?? ''}`} type="small" style={{ color: theme.warning }}>
                    {`⚠️ ${w.message}`}
                  </ThemedText>
                ))}
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Its stops are left out and days with nothing else are skipped. Pick your start date above.
              </ThemedText>
            )}
          </Card>
        </>
      ) : null}

      <SectionTitle>How many days?</SectionTitle>
      <Card>
        <LengthSlider min={minDays} original={trip.days.length} max={maxDays} value={sliderValue} onChange={setLength} />
        {sliderValue === trip.days.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            {counts.rated
              ? `Slide left for less time: we keep ${authorName}’s must dos and leave out the stops ${authorName} marked “skip if short on time” first. Slide right for more: we add days with suggestions.`
              : `Slide left for less time: ${authorName} hasn’t rated these stops yet, so we keep the fullest days. Slide right for more: we add days with suggestions.`}
          </ThemedText>
        ) : null}
        {suggested ? (
          <>
            <ThemedText type="small">
              {[
                suggested.plan.dropDayIds.length ? `Skips ${suggested.plan.dropDayIds.map(dayLabel).join(', ')}.` : '',
                counts.must ? `Keeps ${counts.must - suggested.plan.missedMustDos.length} of ${counts.must} must dos.` : '',
                suggested.plan.dropStopIds.length
                  ? `Leaves out ${suggested.plan.dropStopIds.length} skippable stop${suggested.plan.dropStopIds.length > 1 ? 's' : ''} on the days you keep.`
                  : '',
                'Change anything below.',
              ]
                .filter(Boolean)
                .join(' ')}
            </ThemedText>
            {suggested.plan.missedMustDos.length ? (
              <ThemedText type="small" style={{ color: theme.warning }}>
                {`⚠️ Too short for every must do. Left out: ${suggested.plan.missedMustDos.map((m) => m.title).join(', ')}.`}
              </ThemedText>
            ) : null}
            {suggested.plan.travelToCheck.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                {`Check how you get around and where you sleep: the skipped days had ${suggested.plan.travelToCheck.map((m) => m.title).join(', ')}.`}
              </ThemedText>
            ) : null}
          </>
        ) : null}
        {lockedDayIds.length && sliderValue <= trip.days.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            {[eventDayId ? 'the event day' : '', flightDays.size ? 'days your flights are on' : ''].filter(Boolean).join(' and ').replace(/^./, (c) => c.toUpperCase()) +
              ', the first day and the last day always stay.'}
          </ThemedText>
        ) : null}
        {extension ? (
          <>
            <ThemedText type="small">
              {[
                `Adds ${extension.days.length} day${extension.days.length > 1 ? 's' : ''} after ${dayLabel(extension.afterDayId)}${host?.place ? ` in ${host.place}` : ''}.`,
                extension.filled
                  ? `${extension.filled === extension.days.length ? 'Each has' : `${extension.filled} have`} suggested stops picked for this trip’s interests, marked ✨ so they’re not mistaken for ${authorName}’s picks. Untick any you don’t want.`
                  : '',
                extension.filled < extension.days.length
                  ? `${extension.filled ? 'The rest are' : 'They’re'} open days: we don’t have good suggestions ${host?.place ? 'left ' : ''}for this area yet, so they’re yours to plan.`
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
            </ThemedText>
            {extension.filled ? <ThemedText type="small" themeColor="textSecondary">
              Suggestions are sample places for now. Real ones arrive when Google and Viator are connected.
            </ThemedText> : null}
          </>
        ) : null}
      </Card>

      <SectionTitle>Flights</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapBottom}>
        {journeys.length
          ? `Flying from somewhere else? Swap in your own flights, or remove ${authorName}’s.`
          : 'Add the flights that get you there and home.'}
      </ThemedText>
      {journeys.map((j) => {
        const draft = mine.find((d) => d.journeyId === j.id);
        const dayIndex = trip.days.findIndex((d) => d.id === j.dayId);
        const dayOff = droppedDays.has(j.dayId);
        const removed = !draft && j.stopIds.every((id) => dropped.has(id));
        return (
          <Card key={j.id} style={styles.day}>
            <View style={styles.dayHead}>
              <View style={styles.flex}>
                <ThemedText type="small" themeColor="textSecondary">
                  {`Day ${dayIndex + 1}${draft ? ` · ${authorName}’s flight, replaced` : dayOff ? ' · day skipped' : removed ? ' · removed' : ''}`}
                </ThemedText>
                {j.legs.map((s) => (
                  <ThemedText
                    key={s.id}
                    type="smallBold"
                    themeColor={draft || dayOff || removed ? 'textSecondary' : 'text'}
                    style={draft || dayOff || removed ? styles.struck : undefined}>
                    {s.title}
                  </ThemedText>
                ))}
              </View>
            </View>
            {dayOff ? null : draft ? (
              <>
                <FlightEditor
                  value={draft}
                  onChange={(v) => editDraft(draft.key, v)}
                  dayId={draft.dayId}
                  onDay={(dayId) => editDraft(draft.key, { dayId })}
                  days={dayChoices}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Check the stops around this flight too, like rides to and from the airport.
                </ThemedText>
                <View style={styles.rowActions}>
                  <TextAction label={`Keep ${authorName}’s flight`} onPress={() => removeDraft(draft.key)} />
                </View>
              </>
            ) : (
              <View style={styles.rowActions}>
                {removed ? (
                  <TextAction label="Keep it" onPress={() => dropJourney(j, false)} />
                ) : (
                  <>
                    <TextAction label="Use my own flight" onPress={() => swapInMine(j)} />
                    <TextAction label="Remove" onPress={() => dropJourney(j, true)} />
                  </>
                )}
              </View>
            )}
          </Card>
        );
      })}
      {mine
        .filter((d) => !d.journeyId)
        .map((d) => (
          <Card key={d.key} style={styles.day}>
            <ThemedText type="smallBold">Your flight</ThemedText>
            <FlightEditor
              value={d}
              onChange={(v) => editDraft(d.key, v)}
              dayId={d.dayId}
              onDay={(dayId) => editDraft(d.key, { dayId })}
              days={dayChoices}
            />
            <View style={styles.rowActions}>
              <TextAction label="Remove" onPress={() => removeDraft(d.key)} />
            </View>
          </Card>
        ))}
      <View style={styles.rowActions}>
        <TextAction label="+ Add a flight" onPress={addFlight} />
      </View>

      <SectionTitle>{`Stops · keeping ${kept + addedKept} of ${total + addedTotal}`}</SectionTitle>
      {trip.days.map((day, i) => (
        <Fragment key={day.id}>
        <Card style={styles.day}>
          <View style={styles.dayHead}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>{`Day ${i + 1}${day.title ? ` · ${day.title}` : ''}`}</ThemedText>
            {isEventDay(day.date) ? (
              <ThemedText type="small" themeColor="textSecondary">
                🔒 Event day
              </ThemedText>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => toggleDay(day.id)} hitSlop={8}>
                <ThemedText type="small" themeColor="tint">
                  {skippedDays.includes(day.id) ? 'Keep day' : 'Skip day'}
                </ThemedText>
              </Pressable>
            )}
          </View>
          {day.blurb ? <Blurb text={day.blurb} by={authorName} /> : day.originBlurb && trip.origin ? <Blurb text={day.originBlurb} by={trip.origin.authorName} origin /> : null}
          {day.stops.map((s) => {
            const dayOff = droppedDays.has(day.id) && !isEventDay(day.date);
            const fixed = !!anchor && s.anchorId === anchor.id;
            const swapped = replaced.has(s.id);
            const keep = !dayOff && !swapped && !isDropped(s.id, s.anchorId);
            return (
              <Pressable
                key={s.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: keep }}
                disabled={dayOff || fixed || swapped}
                onPress={() => toggle(s.id)}
                style={styles.stop}>
                <View
                  style={[
                    styles.check,
                    { borderColor: keep ? theme.tint : theme.border, backgroundColor: keep ? theme.tint : 'transparent' },
                  ]}>
                  {keep ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
                </View>
                <View style={styles.flex}>
                  <ThemedText type="small" themeColor={keep ? 'text' : 'textSecondary'}>
                    {s.title}
                  </ThemedText>
                  {takeOf(s) ? <ReviewHint review={takeOf(s)!} /> : null}
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {fixed ? (keep ? '🔒 Event' : 'Left out') : swapped ? 'Yours instead' : keep ? 'Keep' : 'Skip'}
                </ThemedText>
              </Pressable>
            );
          })}
        </Card>
        {extension && extension.afterDayId === day.id
          ? extension.days.map((x, n) => (
              <Card key={x.day.id} style={[styles.day, styles.added, { borderColor: theme.tint }]}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  {`Extra day ${extension.days.length > 1 ? `${n + 1} ` : ''}· ${x.day.stops.length ? '✨ Suggested' : 'Open day'}`}
                </ThemedText>
                {x.day.stops.length ? null : (
                  <ThemedText type="small" themeColor="textSecondary">
                    Free time to plan your own way. Add stops after you create the trip.
                  </ThemedText>
                )}
                {x.day.stops.map((s) => {
                  const keep = !dropped.has(s.id);
                  return (
                    <Pressable
                      key={s.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: keep }}
                      accessibilityLabel={`${s.title}, suggested`}
                      onPress={() => toggle(s.id)}
                      style={styles.stop}>
                      <View
                        style={[
                          styles.check,
                          { borderColor: keep ? theme.tint : theme.border, backgroundColor: keep ? theme.tint : 'transparent' },
                        ]}>
                        {keep ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
                      </View>
                      <View style={styles.flex}>
                        <ThemedText type="small" themeColor={keep ? 'text' : 'textSecondary'}>
                          {s.title}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {['✨ Suggested by TripFork', s.startTime, ...s.tags].filter(Boolean).join(' · ')}
                        </ThemedText>
                      </View>
                      <ThemedText type="small" themeColor="textSecondary">
                        {keep ? 'Keep' : 'Skip'}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </Card>
            ))
          : null}
        </Fragment>
      ))}

      {error ? (
        <ThemedText type="small" style={[styles.gapTop, { color: theme.warning }]}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        <Button label="Create my trip" onPress={create} />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
        {`Photos, costs and bookings stay with ${authorName}. Your trip keeps a “forked from” credit, and ${authorName}’s ratings and notes, with their name on them.`}
      </ThemedText>
    </Screen>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.choice, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : 'transparent' }]}>
      <ThemedText type="small" style={on ? { color: theme.tint } : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** "★★★★★ · Must do" beside a stop, in the traveler-rating coral. */
function ReviewHint({ review }: { review: NonNullable<Trip['days'][number]['stops'][number]['review']> }) {
  const theme = useTheme();
  const parts = [review.stars ? starText(review.stars) : '', review.verdict ? verdictLabel(review.verdict) : ''].filter(Boolean);
  return (
    <>
      {parts.length ? (
        <ThemedText type="small" style={{ color: review.verdict === 'skippable' ? theme.textSecondary : theme.tint }}>
          {parts.join(' · ')}
        </ThemedText>
      ) : null}
      {review.note ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.italic}>
          {`“${review.note}”`}
        </ThemedText>
      ) : null}
    </>
  );
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <ThemedText type="smallBold" themeColor="tint">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const formatRange = (a: string, b: string) => {
  const f = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${f(a)} to ${f(b)}`;
};

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  day: { marginBottom: Spacing.two },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 700 },
  flex: { flex: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, minHeight: 44, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.four },
  gapTop: { marginTop: Spacing.two },
  gapBottom: { marginBottom: Spacing.two },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, marginTop: Spacing.one },
  struck: { textDecorationLine: 'line-through' },
  added: { borderWidth: 1.5, borderStyle: 'dashed' },
  italic: { fontStyle: 'italic' },
});
