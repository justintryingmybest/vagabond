/** Public trip page, tripfork.app/t/<slug>: where links from stories land. Anyone can look; forking asks for sign-in. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View } from 'react-native';

import { AnchorCard } from '@/components/anchor-ui';
import { ExternalLink } from '@/components/external-link';
import { TripMap } from '@/components/map/trip-map';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { DayCostText, StopCostText, TripFitCard } from '@/components/price-ui';
import { ReportTrip } from '@/components/report-trip';
import { Blurb, TravelerReview } from '@/components/review-ui';
import { TravelerRow } from '@/components/social-ui';
import { ForkTree, MixedFromLine, PieceCreditLine, TakeLink } from '@/components/pieces-ui';
import { TripCover } from '@/components/trip-card';
import { TravelLine } from '@/components/travel-ui';
import { TripRecap } from '@/components/trip-recap';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { usePublicTrip } from '@/data/public-trip';
import { useTrips } from '@/data/trip-store';
import { photoSrc } from '@/lib/photos';
import { canTakeStop } from '@/lib/pieces';
import { dayCost, pricedLegs, stopPrice, travelCosts, tripFit } from '@/lib/prices';
import { recapStats, routeStops, showsPageRecap } from '@/lib/recap';
import { reviewCounts } from '@/lib/review';
import { linkHost, safeUrl } from '@/lib/safe-url';
import { photoUploadsBase, siteUrl } from '@/lib/supabase-config';
import { tripLegs } from '@/lib/travel';
import type { Stop, Trip } from '@/lib/types';

/** Site photos load from this site on the web, and from tripfork.app in the iOS app. */
const photoSite = process.env.EXPO_OS === 'web' ? '' : siteUrl;

export default function PublicTripScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = usePublicTrip(slug);
  const store = useTrips();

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
        <View style={styles.actions}>
          <Button label="Explore TripFork" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  const { trip, author, forks } = page;
  const stats = recapStats(trip);
  const isOwner = trip.authorId === store.currentUserId;
  const route = routeStops(trip);
  const isMember = trip.members.some((m) => m.userId === store.currentUserId);
  const recap = showsPageRecap(trip);
  const rated = reviewCounts(trip);
  const allLegs = tripLegs(trip);
  const travel = travelCosts(trip, 'public', allLegs);
  const legs = pricedLegs(trip, 'public', allLegs);

  return (
    <Screen inTabs={false} hero={<TripCover trip={trip} byline={`by @${author.handle}`} />}>
      <Stack.Screen options={{ title: trip.destination }} />

      {isOwner ? null : <TravelerRow trip={trip} author={author} />}
      <MixedFromLine trip={trip} />

      <View style={styles.pills}>
        <Pill tone="tint" label={forks === 0 ? 'New, fork it first' : forks === 1 ? 'Forked once' : `Forked ${forks} times`} />
        <Pill label={`${stats.days} days`} />
        <Pill label={`${stats.stops} stops`} />
        {stats.km > 0 ? <Pill label={`${stats.km.toLocaleString('en-US')} km`} /> : null}
        {rated.must ? <Pill tone="success" label={`${rated.must} must do${rated.must > 1 ? 's' : ''}`} /> : null}
      </View>

      {recap ? <TripRecap trip={trip} handle={author.handle} role={isOwner ? 'owner' : isMember ? 'member' : 'visitor'} /> : null}

      <View style={styles.actions}>
        {/* With a recap, its own prompt holds the fork button. */}
        {!recap || isMember ? (
          <Button label="Fork this trip" onPress={() => router.push({ pathname: '/fork/[id]', params: { id: slug } })} />
        ) : null}
        {!isMember ? (
          <Button variant="secondary" label="Take some days" onPress={() => router.push({ pathname: '/take/[id]', params: { id: slug } })} />
        ) : null}
        {isOwner && !recap ? (
          <Button
            variant="secondary"
            label="Share recap"
            onPress={() => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })}
          />
        ) : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
        {trip.anchor
          ? 'Forking copies the plan into your own trip. Plan it around your own event’s date, or leave the event out.'
          : 'Forking copies the plan into your own trip, so you can change dates and stops, or make it shorter.'}
      </ThemedText>

      <TripFitCard fit={tripFit(trip, 'public', travel)} />

      {trip.blurb || trip.origin?.blurb ? (
        <Card style={styles.notes}>
          {trip.origin?.blurb ? <Blurb text={trip.origin.blurb} by={trip.origin.authorName} origin /> : null}
          <Blurb text={trip.blurb} by={author.name} />
        </Card>
      ) : null}

      <AnchorCard trip={trip} showWarnings={false} />

      {route.length ? (
        <View style={styles.map}>
          <TripMap
            height={240}
            showRoute
            markers={route.map((s, n) => ({ id: s.id, location: s.location, label: String(n + 1), title: s.title }))}
          />
        </View>
      ) : null}

      {trip.days.map((day, i) => (
        <View key={day.id}>
          <SectionTitle>{`Day ${i + 1}${day.title ? ` · ${day.title}` : ''}`}</SectionTitle>
          <DayCostText total={dayCost(trip, i, 'public', [travel(i)])} />
          <Card>
            {day.from ? <PieceCreditLine from={day.from} what="Day from" /> : null}
            {day.originBlurb && (day.from || trip.origin) ? <Blurb text={day.originBlurb} by={day.from?.authorName ?? trip.origin!.authorName} origin /> : null}
            <Blurb text={day.blurb} by={author.name} />
            {day.stops.map((s) => {
              const leg = legs[i]?.find((l) => l.toId === s.id);
              return (
                <View key={s.id}>
                  {leg ? <TravelLine leg={leg} /> : null}
                  <PublicStop trip={trip} stop={s} by={author.name} originBy={s.from?.authorName ?? trip.origin?.authorName} />
                  {s.from && s.from.tripId !== day.from?.tripId ? <View style={styles.indent}><PieceCreditLine from={s.from} /></View> : null}
                  {!isMember && canTakeStop(s) ? <View style={styles.indent}><TakeLink trip={trip} stopId={s.id} /></View> : null}
                </View>
              );
            })}
            {!isMember && day.stops.some(canTakeStop) ? <View style={styles.dayTake}><TakeLink trip={trip} dayId={day.id} /></View> : null}
          </Card>
        </View>
      ))}
      <ForkTree trip={trip} forks={forks} authorName={author.name} />
      {!isOwner && !isMember ? <ReportTrip tripId={trip.id} /> : null}
    </Screen>
  );
}

function PublicStop({ trip, stop: s, by, originBy }: { trip: Trip; stop: Stop; by: string; originBy?: string }) {
  const link = safeUrl(s.booking.url);
  const photos = (s.photos ?? []).map((p) => photoSrc(p, photoSite, photoUploadsBase)).filter((p): p is string => !!p);
  return (
    <View style={styles.stopBlock}>
      <View style={styles.stop}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.time}>
          {s.startTime ?? ''}
        </ThemedText>
        <View style={styles.flex}>
          <ThemedText type="small">{s.title}</ThemedText>
          {s.notes ? (
            <ThemedText type="small" themeColor="textSecondary">
              {s.notes}
            </ThemedText>
          ) : null}
          <StopCostText price={stopPrice(trip, s, 'public')} paidBy={by} />
          <TravelerReview review={s.review} by={by} stopTitle={s.title} />
          {originBy ? <TravelerReview review={s.originReview} by={originBy} stopTitle={s.title} origin /> : null}
          {link ? (
            <ExternalLink href={link}>
              <ThemedText type="small" themeColor="tint">{`${s.booking.provider ?? 'Book'} · ${linkHost(link)}`}</ThemedText>
            </ExternalLink>
          ) : s.booking.provider && s.booking.status !== 'not_needed' ? (
            <ThemedText type="small" themeColor="textSecondary">{`Booked with ${s.booking.provider}`}</ThemedText>
          ) : null}
        </View>
      </View>
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
          {photos.map((src) => (
            <Image key={src} source={{ uri: src }} style={styles.photo} accessibilityLabel={`Photo from ${s.title}`} />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stopBlock: { gap: Spacing.two, paddingVertical: Spacing.one },
  photos: { gap: Spacing.two, paddingLeft: 60 },
  photo: { width: 150, height: 200, borderRadius: Radius.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  gapTop: { marginTop: Spacing.two },
  notes: { marginTop: Spacing.three, gap: Spacing.two },
  map: { marginTop: Spacing.three, borderRadius: Radius.lg, overflow: 'hidden' },
  stop: { flexDirection: 'row', gap: Spacing.two },
  time: { width: 52 },
  indent: { paddingLeft: 60 },
  dayTake: { marginTop: Spacing.two },
  flex: { flex: 1 },
});
