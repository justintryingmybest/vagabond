/**
 * Today on a trip: what's next, how to get there, the booking code, and
 * did it / skipped / swapped for every stop as the day goes. Works without
 * signal once the trip is kept on the phone (src/lib/offline-trip.ts).
 * Only the trip's own travelers can open it.
 */
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TripMap } from '@/components/map/trip-map';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { BookingTicket, OutcomeButtons } from '@/components/today-ui';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { dropAppOffline, isOnline, keepAppOffline, offlineShellSupported } from '@/lib/offline-shell';
import {
  clearPending,
  listOffline,
  loadOffline,
  OFFLINE_KEEP_DAYS,
  offlineOwner,
  pendingFor,
  queueOutcome,
  removeOffline,
  saveOffline,
  withPending,
  type OfflineEntry,
} from '@/lib/offline-trip';
import { asItHappened, followReality, localToday, nextStop, outcomeCounts, STOP_PHOTOS_MAX, tripPhase } from '@/lib/outcome';
import { pickPhotoJpeg } from '@/lib/photo-pick';
import { canUploadPhotos, uploadStopPhoto } from '@/lib/photo-upload';
import { photoSrc } from '@/lib/photos';
import { safeUrl } from '@/lib/safe-url';
import { photoUploadsBase, siteUrl } from '@/lib/supabase-config';
import { clock12, dayLegs, formatMinutes, MODE_ICON, modeLabel, toMin, type Leg } from '@/lib/travel';
import type { Stop, StopOutcome, Trip } from '@/lib/types';

const photoSite = process.env.EXPO_OS === 'web' ? '' : siteUrl;

export default function TodayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useTrips();
  const today = localToday();
  const live = store.getTrip(id);
  // With no signal the sign-in may not refresh, so the app can't tell who's signed in for a while:
  // fall back to the account that kept trips on this phone.
  const me = !live && !isOnline() && !store.cloud ? (offlineOwner() ?? store.currentUserId) : store.currentUserId;
  const [offline, setOffline] = useState<OfflineEntry | undefined>(() => loadOffline(me, id, today));
  const [pending, setPending] = useState(() => pendingFor(me, id, today));
  const [online, setOnline] = useState(isOnline());
  const [picked, setPicked] = useState<number | undefined>();
  const [message, setMessage] = useState<string | null>(null);

  // Follow the connection on the web.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // Keep the phone's copy up to date while online.
  useEffect(() => {
    if (!live || !online || !loadOffline(me, id, today)) return;
    // A short wait, so a burst of edits is written to the phone once.
    const timer = setTimeout(() => {
      saveOffline(me, live, today);
      setOffline(loadOffline(me, id, today));
    }, 400);
    return () => clearTimeout(timer);
  }, [live, online, me, id, today]);

  // Send marks made without signal once there's a connection and the trip has loaded.
  useEffect(() => {
    if (!online || !live || !pending.length) return;
    // Wait a moment after coming back online, so the connection has settled.
    const timer = setTimeout(() => {
      for (const p of pending) store.setOutcome(live.id, p.stopId, p.outcome);
      clearPending(me, id, today);
      setPending([]);
      setMessage(`${pending.length === 1 ? 'One mark' : `${pending.length} marks`} made offline ${pending.length === 1 ? 'was' : 'were'} saved.`);
    }, 1000);
    return () => clearTimeout(timer);
  }, [online, live, pending, store, me, id, today]);

  const base = live ?? offline?.trip;
  const trip = useMemo(() => (base ? withPending(base, pending) : undefined), [base, pending]);

  const mark = useCallback(
    (stopId: string, o: StopOutcome | undefined) => {
      if (!trip) return;
      if (!live || (store.cloud && !online)) {
        if (queueOutcome(me, { tripId: trip.id, stopId, outcome: o }, today)) {
          setPending(pendingFor(me, trip.id, today));
          setMessage('No connection. Saved on this phone, and sent when you’re back online.');
        } else {
          setMessage('No connection, so that wasn’t saved. Keep this trip on your phone to mark stops offline.');
        }
        return;
      }
      store.setOutcome(trip.id, stopId, o);
    },
    [trip, store, online, live, me, today],
  );

  if (!trip && store.loading && online) {
    return (
      <Screen inTabs={false} title="Loading…">
        <ActivityIndicator />
      </Screen>
    );
  }
  if (!trip) {
    return (
      <Screen inTabs={false} title="Trip not found">
        <ThemedText themeColor="textSecondary">
          {online ? 'This trip may have been deleted.' : 'No connection, and this trip isn’t kept on this phone.'}
        </ThemedText>
      </Screen>
    );
  }
  if (!trip.members.some((m) => m.userId === me)) {
    return (
      <Screen inTabs={false} title="Today">
        <ThemedText themeColor="textSecondary">Only travelers on this trip can open its Today view.</ThemedText>
        <View style={styles.gapTop}>
          <Button label="See the trip" onPress={() => router.replace({ pathname: '/trip/[id]', params: { id: trip.id } })} />
        </View>
      </Screen>
    );
  }

  const phase = tripPhase(trip, today);
  const defaultIdx = phase.phase === 'during' ? phase.dayIndex : phase.phase === 'before' ? 0 : trip.days.length - 1;
  const idx = Math.min(Math.max(0, picked ?? defaultIdx), trip.days.length - 1);
  const day = trip.days[idx];
  const legs = day ? dayLegs(followReality(trip), idx, me) : [];
  const next = day ? nextStop(day, me) : undefined;
  const tomorrow = trip.days[idx + 1];
  const counts = outcomeCounts(trip);
  const isToday = phase.phase === 'during' && idx === phase.dayIndex;

  return (
    <Screen inTabs={false} title={isToday ? 'Today' : day ? `Day ${idx + 1}` : 'Today'} subtitle={trip.title}>
      <Stack.Screen options={{ title: trip.destination || 'Today' }} />

      {!online ? (
        <Card style={[styles.banner, styles.gapTop]}>
          <ThemedText type="smallBold">📴 No connection</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {offline
              ? `Showing the copy kept on this phone, from ${timeAgo(offline.savedAt)}. Marks are sent when you’re back online. Maps and directions need signal.`
              : 'This trip isn’t kept on this phone, so what you see may be out of date.'}
          </ThemedText>
        </Card>
      ) : null}

      <PhaseLine trip={trip} phase={phase} counts={counts} />
      {message ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
          {message}
        </ThemedText>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
        {trip.days.map((d, i) => (
          <DayChip
            key={d.id}
            label={phase.phase === 'during' && i === phase.dayIndex ? 'Today' : `Day ${i + 1}`}
            sub={shortDate(d.date)}
            on={i === idx}
            onPress={() => setPicked(i)}
          />
        ))}
      </ScrollView>

      {day ? (
        <>
          {next ? (
            <UpNext
              stop={next}
              leg={legs.find((l) => l.toId === next.id)}
              isToday={isToday}
              online={online}
              onMark={(o) => mark(next.id, o)}
            />
          ) : (
            <Card style={[styles.gapTop, styles.card]}>
              <ThemedText type="smallBold">
                {day.stops.length ? (isToday ? 'That’s everything for today 🎉' : 'Every stop on this day is marked.') : 'Nothing planned for this day.'}
              </ThemedText>
              {tomorrow?.stops.length ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`Next up: ${tomorrow.stops[0].title}${tomorrow.stops[0].startTime ? ` at ${clock12(toMin(tomorrow.stops[0].startTime)!)}` : ''}.`}
                </ThemedText>
              ) : null}
            </Card>
          )}

          <SectionTitle>{`${isToday ? 'Today' : `Day ${idx + 1}`} · ${day.title ?? shortDate(day.date)}`}</SectionTitle>
          {online ? (
            <TripMap
              height={160}
              showRoute
              markers={day.stops
                .filter((s) => s.outcome?.status !== 'skipped')
                .map(asItHappened)
                .map((s, n) => ({ id: s.id, location: s.location, label: String(n + 1), title: s.title, muted: !!s.outcome }))}
            />
          ) : null}
          <View style={styles.list}>
            {day.stops.map((s) => (
              <DayStop key={s.id} tripId={trip.id} stop={s} me={me} isNext={s.id === next?.id} onMark={(o) => mark(s.id, o)} />
            ))}
          </View>

          {tomorrow && tomorrow.stops.length ? <Tomorrow day={tomorrow} label={isToday ? 'Tomorrow' : `Day ${idx + 2}`} /> : null}
        </>
      ) : null}

      <KeepOnPhone trip={live ?? trip} me={me} today={today} saved={offline} online={online} onChange={setOffline} />

      <View style={styles.gapTop}>
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/trip/[id]', params: { id: trip.id } })}>
          <ThemedText type="smallBold" themeColor="tint">
            Full trip plan ›
          </ThemedText>
        </Pressable>
      </View>
    </Screen>
  );
}

function PhaseLine({
  trip,
  phase,
  counts,
}: {
  trip: Trip;
  phase: ReturnType<typeof tripPhase>;
  counts: ReturnType<typeof outcomeCounts>;
}) {
  const marked = counts.done + counts.skipped + counts.swapped;
  const tally = [
    counts.done ? `${counts.done} done` : '',
    counts.skipped ? `${counts.skipped} skipped` : '',
    counts.swapped ? `${counts.swapped} swapped` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  let text: string;
  if (phase.phase === 'before') {
    text = `Your trip starts ${phase.daysToGo === 1 ? 'tomorrow' : `in ${phase.daysToGo} days`}. Here’s how each day will look.`;
  } else if (phase.phase === 'during') {
    text = `Day ${phase.dayIndex + 1} of ${trip.days.length}.${tally ? ` So far: ${tally}.` : ' Mark each stop as you go, and your recap and forks follow what really happened.'}`;
  } else {
    text = marked
      ? `This trip is over: ${tally}. Your recap and anyone who forks it follow what really happened.`
      : 'This trip is over. Mark what you did, skipped or swapped, and your recap and forks follow the real trip.';
  }
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
      {text}
    </ThemedText>
  );
}

function DayChip({ label, sub, on, onPress }: { label: string; sub: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.dayChip, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : theme.backgroundElement }]}>
      <ThemedText type="smallBold" style={{ color: on ? theme.tint : theme.text }}>
        {label}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {sub}
      </ThemedText>
    </Pressable>
  );
}

/** The next stop, big: when, how to get there, the booking, and the buttons. */
function UpNext({
  stop,
  leg,
  isToday,
  online,
  onMark,
}: {
  stop: Stop;
  leg?: Leg;
  isToday: boolean;
  online: boolean;
  onMark: (o: StopOutcome | undefined) => void;
}) {
  const theme = useTheme();
  const directions = safeUrl(leg?.directions) ?? mapsSearch(stop);
  return (
    <Card style={[styles.gapTop, styles.card, { borderColor: theme.tint }]}>
      <ThemedText type="small" style={[styles.eyebrow, { color: theme.tint }]}>
        {isToday ? 'UP NEXT' : 'FIRST UNMARKED STOP'}
      </ThemedText>
      <ThemedText type="subtitle">{stop.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {[stop.startTime ? clock12(toMin(stop.startTime)!) : '', kindLabel(stop)].filter(Boolean).join(' · ')}
      </ThemedText>
      {stop.notes ? <ThemedText type="small">{stop.notes}</ThemedText> : null}

      {leg && !leg.covered ? (
        <View style={[styles.leg, { backgroundColor: theme.background }]}>
          <ThemedText type="small">
            {`${MODE_ICON[leg.mode]} ${modeLabel(leg)}${leg.minutes ? `, about ${formatMinutes(leg.minutes)}` : ''}${leg.fromLodging ? ' from where you’re staying' : ` from ${leg.fromTitle}`}`}
          </ThemedText>
          {leg.leaveBy ? (
            <ThemedText type="smallBold">{`Leave by ${clock12(toMin(leg.leaveBy)!)}`}</ThemedText>
          ) : null}
          {leg.warning ? (
            <ThemedText type="small" themeColor="warning">
              {leg.warning}
            </ThemedText>
          ) : null}
        </View>
      ) : null}

      <View style={styles.row}>
        <Button label="Directions" onPress={() => WebBrowser.openBrowserAsync(directions)} />
      </View>
      {!online ? (
        <ThemedText type="small" themeColor="textSecondary">
          Directions open in your maps app, which may need signal.
        </ThemedText>
      ) : null}

      <BookingTicket stop={stop} />
      <OutcomeButtons stop={stop} onMark={onMark} />
    </Card>
  );
}

/** One stop in the day's list, with its outcome and quick buttons. */
function DayStop({
  tripId,
  stop,
  me,
  isNext,
  onMark,
}: {
  tripId: string;
  stop: Stop;
  me: string; isNext: boolean; onMark: (o: StopOutcome | undefined) => void }) {
  const store = useTrips();
  const theme = useTheme();
  const real = asItHappened(stop);
  const mine = stop.skippedBy.includes(me);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photos = (stop.photos ?? []).map((p) => photoSrc(p, photoSite, photoUploadsBase)).filter((p): p is string => !!p);
  const canPhoto =
    store.cloud && canUploadPhotos() && isOnline() && (stop.outcome?.status === 'done' || stop.outcome?.status === 'swapped') && photos.length < STOP_PHOTOS_MAX;

  const addPhoto = async () => {
    setError(null);
    try {
      const jpeg = await pickPhotoJpeg();
      if (!jpeg) return;
      setBusy(true);
      const ref = await uploadStopPhoto(jpeg);
      store.addStopPhoto(tripId, stop.id, ref);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t add that photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={[styles.card, isNext && { borderColor: theme.tint }, (stop.outcome?.status === 'skipped' || mine) && styles.dim]}>
      <View style={styles.stopHead}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.time}>
          {stop.startTime ? clock12(toMin(stop.startTime)!) : ''}
        </ThemedText>
        <View style={styles.flex}>
          <ThemedText type="smallBold" style={stop.outcome?.status === 'skipped' ? styles.struck : undefined}>
            {real.title}
          </ThemedText>
          {stop.outcome?.status === 'swapped' ? (
            <ThemedText type="small" themeColor="textSecondary">{`Instead of ${stop.title}`}</ThemedText>
          ) : null}
          <View style={styles.pills}>
            {mine ? <Pill label="You’re skipping this" /> : null}
            {stop.booking.status === 'booked' && stop.booking.confirmationCode ? (
              <Pill tone="success" label={`🎟️ ${stop.booking.confirmationCode}`} />
            ) : stop.booking.status === 'to_book' ? (
              <Pill tone="warning" label="Not booked" />
            ) : null}
          </View>
        </View>
      </View>
      {!isNext ? <OutcomeButtons stop={stop} onMark={onMark} compact /> : null}
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
          {photos.map((src, i) => (
            <Image key={src} source={{ uri: src }} style={styles.photo} accessibilityLabel={`Your photo ${i + 1} from ${real.title}`} />
          ))}
        </ScrollView>
      ) : null}
      {canPhoto ? (
        <Pressable accessibilityRole="button" onPress={addPhoto} disabled={busy} hitSlop={6}>
          <ThemedText type="smallBold" themeColor="tint">
            {busy ? 'Adding photo…' : photos.length ? '+ Add another photo' : '📷 Add a photo'}
          </ThemedText>
        </Pressable>
      ) : null}
      {error ? (
        <ThemedText type="small" themeColor="warning">
          {error}
        </ThemedText>
      ) : null}
    </Card>
  );
}

function Tomorrow({ day, label }: { day: Trip['days'][number]; label: string }) {
  const booked = day.stops.filter((s) => s.booking.status === 'booked');
  const toBook = day.stops.filter((s) => s.booking.status === 'to_book');
  const first = day.stops[0];
  return (
    <>
      <SectionTitle>{label}</SectionTitle>
      <Card style={styles.card}>
        <ThemedText type="small">
          {`${first.startTime ? `Starts ${clock12(toMin(first.startTime)!)} with ` : 'Starts with '}${first.title}. ${day.stops.length} stop${day.stops.length === 1 ? '' : 's'}.`}
        </ThemedText>
        {booked.length ? (
          <ThemedText type="small" themeColor="textSecondary">{`Booked: ${booked.map((s) => s.title).join(', ')}.`}</ThemedText>
        ) : null}
        {toBook.length ? (
          <ThemedText type="small" themeColor="warning">{`Still to book: ${toBook.map((s) => s.title).join(', ')}.`}</ThemedText>
        ) : null}
      </Card>
    </>
  );
}

/** Keep the trip on this phone for when there's no signal, or take it off. */
function KeepOnPhone({
  trip,
  me,
  today,
  saved,
  online,
  onChange,
}: {
  trip: Trip;
  me: string;
  today: string;
  saved?: OfflineEntry;
  online: boolean;
  onChange: (e: OfflineEntry | undefined) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const keep = async () => {
    if (!saveOffline(me, trip, today)) {
      setStatus(
        tripPhase(trip, today).phase === 'after'
          ? `Trips are kept on the phone only until ${OFFLINE_KEEP_DAYS} days after they end.`
          : 'Couldn’t save it on this phone. Storage may be full or blocked (private browsing).',
      );
      return;
    }
    onChange(loadOffline(me, trip.id, today));
    const shell = offlineShellSupported() ? await keepAppOffline() : true;
    setStatus(shell ? null : 'Saved. This browser may not open TripFork without signal, so open this page before you lose it.');
  };
  const remove = () => {
    removeOffline(me, trip.id, today);
    onChange(undefined);
    setStatus('Removed from this phone.');
    if (!listOffline(me, today).length) void dropAppOffline();
  };
  return (
    <>
      <SectionTitle>Without signal</SectionTitle>
      <Card style={styles.card}>
        {saved ? (
          <>
            <ThemedText type="smallBold">{`📲 Kept on this phone · updated ${timeAgo(saved.savedAt)}`}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`The plan and your booking codes open here with no signal. Prices, who paid and group votes aren’t kept. It’s removed when you sign out, or ${OFFLINE_KEEP_DAYS} days after the trip ends.`}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={remove} hitSlop={6}>
              <ThemedText type="smallBold" themeColor="tint">
                Remove from this phone
              </ThemedText>
            </Pressable>
          </>
        ) : (
          <>
            <ThemedText type="small">
              Keep this trip on your phone so Today opens with no signal: the plan and your booking codes, nothing about money.
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`Anyone using this phone could see your booking codes. It’s removed when you sign out, or ${OFFLINE_KEEP_DAYS} days after the trip ends.`}
            </ThemedText>
            {online ? <Button variant="secondary" label="Keep on this phone" onPress={keep} /> : null}
          </>
        )}
        {status ? (
          <ThemedText type="small" themeColor="textSecondary">
            {status}
          </ThemedText>
        ) : null}
      </Card>
    </>
  );
}

const KIND_LABEL: Record<Stop['kind'], string> = {
  place: 'Sight',
  food: 'Food',
  excursion: 'Excursion',
  flight: 'Flight',
  lodging: 'Place to stay',
  transit: 'Getting there',
};
const kindLabel = (s: Stop) => KIND_LABEL[s.kind] ?? '';

const mapsSearch = (s: Stop) =>
  `https://www.google.com/maps/search/?api=1&query=${s.location.lat.toFixed(5)},${s.location.lng.toFixed(5)}`;

function shortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (!Number.isFinite(mins) || mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const styles = StyleSheet.create({
  gapTop: { marginTop: Spacing.two },
  banner: { gap: 4 },
  card: { gap: Spacing.two },
  eyebrow: { fontWeight: '800', letterSpacing: 1 },
  days: { gap: Spacing.two, paddingVertical: Spacing.three },
  dayChip: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', minWidth: 72 },
  leg: { borderRadius: Radius.md, padding: Spacing.two, gap: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  list: { gap: Spacing.two, marginTop: Spacing.two },
  stopHead: { flexDirection: 'row', gap: Spacing.two },
  time: { width: 64 },
  flex: { flex: 1, gap: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dim: { opacity: 0.6 },
  struck: { textDecorationLine: 'line-through' },
  photos: { gap: Spacing.two },
  photo: { width: 96, height: 128, borderRadius: Radius.md },
});
