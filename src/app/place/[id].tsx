/**
 * Place page: photos, rating, dishes, hours and reviews for one suggestion,
 * with "Add to a trip" and, for tours, link-out booking.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TripMap } from '@/components/map/trip-map';
import {
  CATEGORY,
  durationLabel,
  PlaceImage,
  priceLabel,
  SampleTag,
  SourceNote,
  Stars,
} from '@/components/place-ui';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { tripPowers } from '@/components/shared-draft';
import { useTheme } from '@/hooks/use-theme';
import { places, type PlaceDetails } from '@/integrations';
import { openAt } from '@/integrations/sample/build';
import { formatMoney } from '@/lib/costs';
import { addDays } from '@/lib/dates';
import { stopFromPlace } from '@/lib/place-stop';
import { linkHost, safeUrl } from '@/lib/safe-url';
import { uuid } from '@/lib/trip-ops';

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [place, setPlace] = useState<PlaceDetails | null | undefined>(undefined);
  const [shown, setShown] = useState(0);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let live = true;
    places
      .details(String(id))
      .then((p) => live && setPlace(p ?? null))
      .catch(() => live && setPlace(null));
    return () => {
      live = false;
    };
  }, [id]);

  if (place === undefined) return <Screen inTabs={false}>{null}</Screen>;
  if (place === null) {
    return (
      <Screen inTabs={false} title="Place not found">
        <ThemedText themeColor="textSecondary">This place isn’t available any more.</ThemedText>
      </Screen>
    );
  }

  const cat = CATEGORY[place.category];
  const open = openAt(place.hours, new Date());
  const today = (new Date().getDay() + 6) % 7;
  const meta = [place.cuisine ?? cat.label, priceLabel(place.priceLevel), place.neighborhood].filter(Boolean).join(' · ');
  const isTour = place.category === 'tour';
  // Partner data is untrusted: only open plain https links.
  const bookUrl = safeUrl(place.bookingUrl);
  const credits = [...place.photos, ...(place.dishes ?? []).map((d) => d.photo)].filter(
    (p, i, all) => p?.credit && all.findIndex((q) => q?.credit === p.credit && q?.alt === p.alt) === i,
  );

  return (
    <Screen
      inTabs={false}
      hero={
        <View style={styles.hero}>
          <PlaceImage photo={place.photos[shown]} category={place.category} style={styles.heroImg} big />
          {place.photos.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              {place.photos.map((p, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`Photo ${i + 1}: ${p.alt}`}
                  onPress={() => setShown(i)}
                  style={[styles.stripItem, i === shown && { borderColor: theme.tint }]}>
                  <PlaceImage photo={p} category={place.category} style={styles.stripImg} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </View>
      }>
      <Stack.Screen options={{ title: place.name }} />

      <View style={styles.head}>
        <View style={styles.titleRow}>
          <ThemedText type="subtitle" style={styles.flex}>
            {place.name}
          </ThemedText>
          {place.sample ? <SampleTag /> : null}
        </View>
        <Stars rating={place.rating} count={place.reviewCount} />
        <ThemedText type="small" themeColor="textSecondary">
          {meta}
        </ThemedText>
        <View style={[styles.row, styles.wrap]}>
          {isTour ? (
            <>
              {place.priceCents != null ? (
                <Pill tone="tint" label={`From ${formatMoney(place.priceCents, place.currency)} per person`} />
              ) : null}
              {place.durationMinutes ? <Pill label={durationLabel(place.durationMinutes)!} /> : null}
            </>
          ) : open != null ? (
            <Pill tone={open ? 'success' : 'warning'} label={open ? 'Open now' : 'Closed now'} />
          ) : null}
          {place.tags.map((t) => (
            <Pill key={t} label={t} />
          ))}
        </View>
      </View>

      <View style={[styles.row, styles.wrap]}>
        <Button label={adding ? 'Close' : 'Add to a trip'} onPress={() => setAdding((a) => !a)} />
        {bookUrl ? (
          <Button
            variant="secondary"
            label={`Book on ${linkHost(bookUrl) || place.provider}`}
            onPress={() => WebBrowser.openBrowserAsync(bookUrl)}
          />
        ) : null}
      </View>

      {adding ? <AddToTrip place={place} onDone={() => setAdding(false)} /> : null}

      <ThemedText style={styles.desc}>{place.description}</ThemedText>

      {place.dishes?.length ? (
        <>
          <SectionTitle>{place.category === 'bar' ? 'Popular drinks' : 'Popular dishes'}</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dishes}>
            {place.dishes.map((d) => (
              <Card key={d.name} style={styles.dish}>
                <PlaceImage photo={d.photo} category={place.category} style={styles.dishImg} />
                <ThemedText type="smallBold" numberOfLines={2}>
                  {d.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                  {[d.priceCents != null ? formatMoney(d.priceCents, place.currency) : null, d.note]
                    .filter(Boolean)
                    .join(' · ')}
                </ThemedText>
              </Card>
            ))}
          </ScrollView>
        </>
      ) : null}

      {place.highlights?.length ? (
        <>
          <SectionTitle>What’s included</SectionTitle>
          <Card>
            {place.highlights.map((h) => (
              <ThemedText key={h} type="small">
                ✓ {h}
              </ThemedText>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle>{isTour ? 'When it runs' : 'Hours'}</SectionTitle>
      <Card>
        {place.hours.map((h, i) => (
          <ThemedText key={h} type={i === today ? 'smallBold' : 'small'} themeColor={i === today ? 'text' : 'textSecondary'}>
            {h}
          </ThemedText>
        ))}
        <ThemedText type="small" themeColor="textSecondary">
          {place.address}
        </ThemedText>
      </Card>

      {place.goodToKnow?.length ? (
        <>
          <SectionTitle>Good to know</SectionTitle>
          <Card>
            {place.goodToKnow.map((t) => (
              <ThemedText key={t} type="small">
                • {t}
              </ThemedText>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle>Reviews</SectionTitle>
      <View style={styles.reviews}>
        {place.reviews.map((r) => (
          <Card key={r.author + r.when}>
            <View style={[styles.row, styles.between]}>
              <View style={styles.row}>
                <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
                  <ThemedText type="smallBold" style={{ color: theme.tint }}>
                    {r.author[0]}
                  </ThemedText>
                </View>
                <ThemedText type="smallBold">{r.author}</ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {r.when}
              </ThemedText>
            </View>
            <ThemedText type="small" style={{ color: theme.warning }}>
              {'★'.repeat(Math.round(r.rating))}
              <ThemedText type="small" themeColor="border">
                {'★'.repeat(5 - Math.round(r.rating))}
              </ThemedText>
            </ThemedText>
            <ThemedText type="small">{r.text}</ThemedText>
          </Card>
        ))}
      </View>

      <SectionTitle>Location</SectionTitle>
      <TripMap
        height={180}
        markers={[{ id: place.id, location: place.location, label: cat.emoji, title: place.name }]}
        initialCenter={place.location}
        initialZoom={14}
      />

      <View style={styles.foot}>
        <SourceNote place={place} />
        {place.sample ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Restaurant, bar and tour names and all reviews are made up for this preview.
          </ThemedText>
        ) : null}
        {credits.length ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Photos:{' '}
            {credits.map((p, i) => {
              const url = safeUrl(p!.creditUrl);
              return (
                <ThemedText key={i} type="caption" themeColor="textSecondary">
                  {i > 0 ? '; ' : ''}
                  {url ? (
                    <ThemedText
                      type="caption"
                      themeColor="textSecondary"
                      style={styles.creditLink}
                      accessibilityRole="link"
                      onPress={() => WebBrowser.openBrowserAsync(url)}>
                      {p!.credit}
                    </ThemedText>
                  ) : (
                    p!.credit
                  )}
                </ThemedText>
              );
            })}
          </ThemedText>
        ) : null}
      </View>
    </Screen>
  );
}

/** Pick one of your trips and a day, or start a new trip with this place. */
function AddToTrip({ place, onDone }: { place: PlaceDetails; onDone: () => void }) {
  const store = useTrips();
  const theme = useTheme();
  const [openTrip, setOpenTrip] = useState<string | null>(null);
  const [added, setAdded] = useState<{ tripId: string; label: string } | null>(null);
  // Trips you're on and still planning. Where you can only suggest (or the plan is locked), it goes in as a suggestion.
  const mine = store.trips.filter((t) => t.members.some((m) => m.userId === store.currentUserId) && !t.publishedAt);
  const suggestOnly = (t: (typeof mine)[number]) => !tripPowers(t, store.currentUserId).canChangePlan;
  const [error, setError] = useState<string | null>(null);

  if (added) {
    return (
      <Card style={{ borderColor: theme.success }}>
        <ThemedText type="smallBold">Added to {added.label}</ThemedText>
        <View style={styles.row}>
          <Button
            label="Open trip"
            onPress={() => {
              onDone();
              router.push({ pathname: '/trip/[id]', params: { id: added.tripId } });
            }}
          />
          <Button variant="secondary" label="Keep browsing" onPress={() => router.back()} />
        </View>
      </Card>
    );
  }

  function startTrip() {
    const start = addDays(new Date().toISOString().slice(0, 10), 30);
    const city = place.address.split(', ').slice(1).join(', ') || place.address;
    const id = store.addTrip({
      title: `Trip to ${city.split(',')[0]}`,
      destination: city,
      country: city.split(', ').pop() ?? '',
      coverEmoji: CATEGORY[place.category].emoji,
      startDate: start,
      endDate: start,
      visibility: 'private',
      days: [{ id: `d-${uuid()}`, date: start, stops: [stopFromPlace(place)] }],
      votes: [],
      expenses: [],
    });
    setAdded({ tripId: id, label: 'a new trip' });
  }

  return (
    <Card>
      <ThemedText type="smallBold">Add {place.name} to…</ThemedText>
      {error ? <ThemedText type="small" themeColor="warning">{error}</ThemedText> : null}
      {mine.map((t) => (
        <View key={t.id}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpenTrip((o) => (o === t.id ? null : t.id))}
            style={[styles.pick, { borderColor: theme.border }]}>
            <ThemedText type="small">
              {t.coverEmoji} {t.title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {openTrip === t.id ? '▾' : '▸'}
            </ThemedText>
          </Pressable>
          {openTrip === t.id
            ? t.days.map((d, i) => (
                <Pressable
                  key={d.id}
                  accessibilityRole="button"
                  onPress={async () => {
                    const label = `Day ${i + 1} of ${t.title}`;
                    if (!suggestOnly(t)) {
                      store.addStop(t.id, d.id, stopFromPlace(place));
                      return setAdded({ tripId: t.id, label });
                    }
                    const s = stopFromPlace(place);
                    try {
                      await store.suggestStop(t.id, d.id, { title: s.title, kind: s.kind, location: s.location, tags: s.tags, ...(s.placeId ? { placeId: s.placeId } : {}) });
                      setAdded({ tripId: t.id, label: `${label} as a suggestion for the group` });
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                  style={[styles.pick, styles.day, { backgroundColor: theme.background }]}>
                  <ThemedText type="small">
                    Day {i + 1}
                    {d.title ? ` · ${d.title}` : ''}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {d.stops.length} {d.stops.length === 1 ? 'stop' : 'stops'}
                  </ThemedText>
                </Pressable>
              ))
            : null}
        </View>
      ))}
      <Button variant="secondary" label="Start a new trip with this" onPress={startTrip} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: Spacing.two, marginBottom: Spacing.three },
  heroImg: { width: '100%', height: 280, borderRadius: Radius.lg },
  strip: { gap: Spacing.two },
  stripItem: { borderWidth: 2, borderColor: 'transparent', borderRadius: Radius.md + 2 },
  stripImg: { width: 72, height: 54 },
  head: { gap: 4, marginBottom: Spacing.three },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between' },
  desc: { marginTop: Spacing.three },
  dishes: { gap: Spacing.three, paddingBottom: Spacing.two },
  dish: { width: 168, padding: Spacing.two, gap: 4 },
  dishImg: { width: '100%', height: 112 },
  reviews: { gap: Spacing.three },
  avatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pick: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  day: { paddingHorizontal: Spacing.three, borderRadius: Radius.sm, marginTop: 4 },
  creditLink: { textDecorationLine: 'underline' },
  foot: { gap: 4, marginTop: Spacing.four },
});
