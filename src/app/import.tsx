/**
 * Add a past trip from elsewhere: paste an itinerary (or choose a calendar
 * or text file), add photos from the camera roll, or both. TripFork lays it
 * out by day and place, the traveler fixes it up, and it's saved as a
 * private trip they can rate, recap and publish like any other.
 *
 * Photo dates and positions are read on this device only. Photos are
 * redrawn without metadata before upload, and photo positions are rounded
 * and can be switched off (src/lib/import-trip.ts).
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AirportField } from '@/components/airport-field';
import { DateField } from '@/components/date-picker';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useAccountGate } from '@/data/account-gate';
import { useAuth } from '@/data/auth';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { shortDate } from '@/lib/calendar';
import type { Airport } from '@/lib/flights';
import { parseImport, IMPORT_TEXT_MAX } from '@/lib/import-text';
import {
  addPhotos,
  draftFromText,
  draftProblem,
  draftToTrip,
  dropPhotoSpot,
  editStop,
  IMPORT_PHOTOS_MAX,
  keptStops,
  setPlace,
  shiftDraft,
  type DraftStop,
  type TripDraft,
} from '@/lib/import-trip';
import { pickTripPhotos, releasePhotos, type PickedPhoto } from '@/lib/photo-batch';
import { canUploadPhotos, discardStopPhotos, uploadStopPhoto } from '@/lib/photo-upload';
import { canPickTextFile, pickTextFile } from '@/lib/text-file';
import { uuid } from '@/lib/trip-ops';
import type { StopKind } from '@/lib/types';

const KINDS: { kind: StopKind; label: string }[] = [
  { kind: 'place', label: 'Sight' },
  { kind: 'food', label: 'Food & drink' },
  { kind: 'excursion', label: 'Tour' },
  { kind: 'lodging', label: 'Stay' },
  { kind: 'transit', label: 'Getting around' },
  { kind: 'flight', label: 'Flight' },
];
const kindLabel = (k: StopKind) => KINDS.find((x) => x.kind === k)?.label ?? 'Sight';
const nextKind = (k: StopKind) => KINDS[(KINDS.findIndex((x) => x.kind === k) + 1) % KINDS.length].kind;

const today = () => new Date().toISOString().slice(0, 10);

const EXAMPLE = `Day 1 – Lisbon
9:30 Walk around Alfama
13:00 Lunch at Time Out Market
Sunset at Miradouro da Senhora do Monte

Day 2
Day trip to Sintra
20:00 Dinner in Bairro Alto`;

export default function ImportScreen() {
  const store = useTrips();
  const auth = useAuth();
  const needAccount = useAccountGate();
  const theme = useTheme();
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [usePlaces, setUsePlaces] = useState(true);
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [place, setPlaceField] = useState<Airport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [readNote, setReadNote] = useState<string | null>(null);

  // Free the photo previews when leaving.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => releasePhotos(photosRef.current), []);

  const photoById = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const uploads = store.cloud && canUploadPhotos();
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  function build(nextText = text, nextPhotos = photos, nextUsePlaces = usePlaces) {
    setError(null);
    const parsed = parseImport(nextText);
    let d = draftFromText(parsed, { today: today() });
    if (nextPhotos.length) d = addPhotos(d, nextPhotos, { usePlaces: nextUsePlaces, today: today() });
    if (!d.days.length) {
      setDraft(null);
      setError('We couldn’t find any stops. Put one stop per line, under a heading for each day.');
      return;
    }
    const stops = d.days.reduce((n, x) => n + x.stops.length, 0);
    const dated = nextPhotos.filter((p) => p.takenAt).length;
    const placed = nextUsePlaces ? nextPhotos.filter((p) => p.gps).length : 0;
    setReadNote(
      [
        `Found ${d.days.length} ${d.days.length === 1 ? 'day' : 'days'} and ${stops} ${stops === 1 ? 'stop' : 'stops'}.`,
        nextPhotos.length
          ? `${dated} of ${nextPhotos.length} photos had a date${nextUsePlaces ? `, ${placed} had a place` : ''}.${dated < nextPhotos.length ? ' Photos without a date are under “More photos” on the last day.' : ''}`
          : '',
        parsed.dropped ? `${parsed.dropped} lines were left out (too long).` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    setPlaceField(null);
    setDraft(d);
  }

  async function chooseFile() {
    setError(null);
    try {
      const t = await pickTextFile();
      if (t != null) setText(t.slice(0, IMPORT_TEXT_MAX));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function choosePhotos() {
    setError(null);
    try {
      const room = IMPORT_PHOTOS_MAX - photos.length;
      if (room <= 0) return setError(`Up to ${IMPORT_PHOTOS_MAX} photos per trip for now.`);
      const picked = await pickTripPhotos(room);
      if (!picked.length) return;
      const next = [...photos, ...picked];
      setPhotos(next);
      if (draft) build(text, next);
    } catch {
      setError('Couldn’t open your photos. Try again.');
    }
  }

  function clearPhotos() {
    releasePhotos(photos);
    setPhotos([]);
    if (draft) build(text, []);
  }

  async function save(withPhotos: boolean) {
    if (!draft) return;
    const problem = draftProblem(draft);
    if (problem) return setError(problem);
    setError(null);
    const wanted = withPhotos
      ? draft.days.flatMap((d) => d.stops.filter((s) => s.keep).flatMap((s) => s.photoIds)).filter((id) => photoById.has(id))
      : [];
    const refs: Record<string, string> = {};
    let failed = 0;
    let lastError = '';
    for (let i = 0; i < wanted.length; i++) {
      setBusy(`Saving photos, ${i + 1} of ${wanted.length}…`);
      try {
        const jpeg = await photoById.get(wanted[i])!.jpeg();
        refs[wanted[i]] = await uploadStopPhoto(jpeg);
      } catch (e) {
        failed++;
        lastError = (e as Error).message;
        // The daily limit won't lift during this import; stop trying.
        if (/tomorrow/i.test(lastError)) break;
      }
    }
    setBusy('Saving your trip…');
    try {
      const id = store.addTrip(draftToTrip(draft, refs, uuid));
      releasePhotos(photos);
      setPhotos([]);
      setBusy(null);
      router.replace({ pathname: '/trip/[id]', params: { id, ...(failed ? { note: `${failed} photos couldn’t be saved. ${lastError}` } : {}) } });
    } catch (e) {
      setBusy(null);
      await discardStopPhotos(Object.values(refs));
      setError(`Couldn’t save the trip: ${(e as Error).message}`);
    }
  }

  const problem = draft ? draftProblem(draft) : null;
  const photoCount = draft ? draft.days.reduce((n, d) => n + d.stops.filter((s) => s.keep).reduce((m, s) => m + s.photoIds.length, 0), 0) : 0;

  return (
    <Screen
      inTabs={false}
      title="Add a past trip"
      subtitle="Bring a trip you planned somewhere else. Paste your itinerary, add your photos, or both. You can fix everything before it’s saved, and it stays private until you publish it.">
      <SectionTitle>Your itinerary</SectionTitle>
      <TextInput
        value={text}
        onChangeText={(t) => setText(t.slice(0, IMPORT_TEXT_MAX))}
        multiline
        placeholder={EXAMPLE}
        placeholderTextColor={theme.textSecondary}
        style={[inputStyle, styles.paste]}
        accessibilityLabel="Paste your itinerary"
        autoCorrect={false}
      />
      <ThemedText type="small" themeColor="textSecondary">
        From notes, an email or a doc: one stop per line, a heading for each day (“Day 2”, “June 4”), times optional.
        {canPickTextFile ? ' Calendar files (.ics) from Google, Apple or TripIt work too.' : ''}
      </ThemedText>
      {canPickTextFile ? (
        <View style={styles.row}>
          <Button variant="secondary" label="Choose a file" onPress={chooseFile} />
        </View>
      ) : null}

      <SectionTitle>Your photos</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {`We use when each photo was taken to place it on the right day, and where, if your phone saved it. That stays on your device: photos are saved without their location or other details. Up to ${IMPORT_PHOTOS_MAX}.`}
      </ThemedText>
      <View style={styles.row}>
        <Button variant="secondary" label={photos.length ? 'Add more photos' : 'Choose photos'} onPress={choosePhotos} />
        {photos.length ? <Button variant="secondary" label="Clear photos" onPress={clearPhotos} /> : null}
      </View>
      {photos.length ? (
        <>
          <View style={styles.thumbs}>
            {photos.slice(0, 12).map((p) => (
              <Image key={p.id} source={{ uri: p.preview }} style={styles.thumb} accessibilityIgnoresInvertColors />
            ))}
            {photos.length > 12 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.more}>{`+${photos.length - 12}`}</ThemedText>
            ) : null}
          </View>
          <Toggle
            on={usePlaces}
            label="Use where photos were taken to place stops (pins are rounded to about 200 m)"
            onPress={() => {
              setUsePlaces(!usePlaces);
              if (draft) build(text, photos, !usePlaces);
            }}
          />
          {!uploads ? (
            <ThemedText type="small" themeColor="warning">
              {auth.cloudAvailable
                ? 'Photos are kept only with an account. Sign in before you start to keep them on the trip. Without one, they still help lay out your days.'
                : 'Photos can’t be saved in this version, but they still help lay out your days.'}
            </ThemedText>
          ) : null}
        </>
      ) : null}

      <View style={styles.row}>
        <Button label={draft ? 'Read it again' : 'Lay out my trip'} onPress={() => build()} />
      </View>
      {draft ? (
        <ThemedText type="small" themeColor="textSecondary">
          {readNote} Reading again starts over and drops your changes below.
        </ThemedText>
      ) : null}
      {error ? (
        <ThemedText type="small" themeColor="warning">
          {error}
        </ThemedText>
      ) : null}

      {draft ? (
        <>
          <SectionTitle>Check it over</SectionTitle>
          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              Trip name
            </ThemedText>
            <TextInput
              value={draft.title}
              onChangeText={(t) => setDraft({ ...draft, title: t.slice(0, 120) })}
              style={inputStyle}
              accessibilityLabel="Trip name"
            />
            <AirportField
              label={draft.destination ? `Where it was: ${draft.country ? `${draft.destination}, ${draft.country}` : draft.destination}. Change it:` : 'Where was it?'}
              value={place}
              placeholder="City, e.g. Lisbon"
              onChange={(a) => {
                setPlaceField(a);
                if (a) setDraft(setPlace(draft, a));
              }}
            />
            <DateField
              label={draft.datesUnknown ? 'When did it start? Tap Change to pick the day' : 'First day'}
              value={draft.days[0].date}
              allowPast
              onChange={(d) => setDraft(shiftDraft(draft, d))}
            />
            <ThemedText type="small" themeColor={draft.datesUnknown ? 'warning' : 'textSecondary'}>
              {draft.datesUnknown
                ? 'Your itinerary doesn’t say when the trip was. Pick the first day and the rest follow in order.'
                : 'Changing the first day moves every day with it.'}
            </ThemedText>
          </Card>

          {draft.days.map((d, i) => (
            <View key={d.key} style={styles.day}>
              <ThemedText type="smallBold">
                {draft.datesUnknown ? `Day ${i + 1}` : shortDate(d.date)}
                {d.title ? ` · ${d.title}` : ''}
              </ThemedText>
              {d.stops.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  Nothing listed.
                </ThemedText>
              ) : null}
              {d.stops.map((s) => (
                <StopEditor
                  key={s.key}
                  stop={s}
                  photos={s.photoIds.map((id) => photoById.get(id)).filter((p): p is PickedPhoto => !!p)}
                  inputStyle={inputStyle}
                  onChange={(patch) => setDraft(editStop(draft, s.key, patch))}
                  onDropSpot={() => setDraft(dropPhotoSpot(draft, s.key))}
                />
              ))}
            </View>
          ))}

          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              {`${keptStops(draft)} stops on ${draft.days.length} days${photoCount ? `, ${photoCount} photos` : ''}. It’s saved as a private trip. Rate stops, add notes and publish it from the trip page when you’re ready.`}
            </ThemedText>
            {problem ? (
              <ThemedText type="small" themeColor="warning">
                {problem}
              </ThemedText>
            ) : null}
            {busy ? (
              <View style={styles.row}>
                <ActivityIndicator />
                <ThemedText type="small">{busy}</ThemedText>
              </View>
            ) : photoCount && !uploads && auth.cloudAvailable ? (
              <View style={styles.row}>
                <Button label="Sign in first" onPress={() => needAccount('photos')} />
                <Button variant="secondary" label="Save without photos" onPress={() => save(false)} />
              </View>
            ) : (
              <View style={styles.row}>
                <Button label="Save trip" onPress={() => save(uploads)} />
              </View>
            )}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function StopEditor({
  stop,
  photos,
  inputStyle,
  onChange,
  onDropSpot,
}: {
  stop: DraftStop;
  photos: PickedPhoto[];
  inputStyle: object[];
  onChange: (patch: Partial<Pick<DraftStop, 'title' | 'keep' | 'kind'>>) => void;
  onDropSpot: () => void;
}) {
  const theme = useTheme();
  return (
    <Card style={{ opacity: stop.keep ? 1 : 0.55 }}>
      <View style={styles.stopHead}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: stop.keep }}
          accessibilityLabel={`Keep ${stop.title}`}
          onPress={() => onChange({ keep: !stop.keep })}
          hitSlop={10}
          style={[styles.check, { borderColor: theme.tint, backgroundColor: stop.keep ? theme.tint : 'transparent' }]}>
          {stop.keep ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
        </Pressable>
        {stop.time ? (
          <ThemedText type="small" themeColor="textSecondary">
            {stop.time}
          </ThemedText>
        ) : null}
        <TextInput
          value={stop.title}
          onChangeText={(t) => onChange({ title: t.slice(0, 120) })}
          style={[inputStyle, styles.flex]}
          accessibilityLabel="Stop name"
        />
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Kind: ${kindLabel(stop.kind)}. Tap to change.`}
          onPress={() => onChange({ kind: nextKind(stop.kind) })}
          style={[styles.chip, { borderColor: theme.border }]}>
          <ThemedText type="small">{`${kindLabel(stop.kind)} ⇄`}</ThemedText>
        </Pressable>
        {stop.fromPhotos ? (
          <Pressable accessibilityRole="button" onPress={onDropSpot} style={[styles.chip, { borderColor: theme.border }]}>
            <ThemedText type="small" themeColor="textSecondary">
              Pin from photos ✕
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      {stop.notes ? (
        <ThemedText type="small" themeColor="textSecondary">
          {stop.notes}
        </ThemedText>
      ) : null}
      {photos.length ? (
        <View style={styles.thumbs}>
          {photos.slice(0, 6).map((p) => (
            <Image key={p.id} source={{ uri: p.preview }} style={styles.thumbSmall} accessibilityIgnoresInvertColors />
          ))}
          {photos.length > 6 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.more}>{`+${photos.length - 6}`}</ThemedText>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function Toggle({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={onPress} style={styles.stopHead}>
      <View style={[styles.check, { borderColor: theme.tint, backgroundColor: on ? theme.tint : 'transparent' }]}>
        {on ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
      </View>
      <ThemedText type="small" style={styles.flex}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  paste: { minHeight: 180, textAlignVertical: 'top' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: Spacing.two, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: Radius.sm },
  thumbSmall: { width: 48, height: 48, borderRadius: Radius.sm },
  more: { marginLeft: 4 },
  day: { gap: Spacing.two, marginTop: Spacing.three },
  stopHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 700 },
  flex: { flex: 1 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 6, minHeight: 36, justifyContent: 'center' },
});
