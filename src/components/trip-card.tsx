import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Gradient, Pill } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { AuthorName, SaveButton } from '@/components/social-ui';
import { FEATURED } from '@/data/featured';
import type { Author } from '@/data/social';
import { isSampleTrip, useTrips } from '@/data/trip-store';
import { editedAgo } from '@/lib/draft';
import { photoSrc, tripPhotos } from '@/lib/photos';
import { siteUrl } from '@/lib/supabase-config';
import { anchorEmoji, anchorSummary } from '@/lib/anchor';
import { dateRange, recapStats } from '@/lib/recap';
import { cleanNote, reviewCounts } from '@/lib/review';
import type { Trip } from '@/lib/types';

/** Cover gradients, picked per trip so a list of trips reads as a colorful feed. */
const COVERS: readonly (readonly [string, string])[] = [
  ['#FF7A45', '#F0386B'],
  ['#2BB8A3', '#2C7BE5'],
  ['#FFB547', '#FF6A3D'],
  ['#7B61FF', '#F0386B'],
  ['#1FA2C4', '#2BB8A3'],
  ['#F0386B', '#8E3BD9'],
];

export function coverFor(id: string): readonly [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return COVERS[h % COVERS.length];
}

/**
 * Where a trip card leads. Someone else's published trip opens its public
 * page (the traveler's take, one route map, no booking codes or prices);
 * your own trips and ones you're on open the full planner.
 */
export function tripHref(trip: Trip, userId: string) {
  const onTrip = trip.authorId === userId || trip.members.some((m) => m.userId === userId);
  if (!onTrip && trip.visibility === 'public' && trip.publishedAt) {
    return { pathname: '/t/[slug]' as const, params: { slug: trip.slug ?? trip.id } };
  }
  return { pathname: '/trip/[id]' as const, params: { id: trip.id } };
}

export function TripCard({
  trip,
  showAuthor = false,
  author,
}: {
  trip: Trip;
  /** Other people's trips: who took it (leads to their profile) and Want to go. */
  showAuthor?: boolean;
  /** The author, for trips loaded from elsewhere that the store doesn't know (implies showAuthor). */
  author?: Author;
}) {
  const store = useTrips();
  const { forkCounts, recentForks, currentUserId, cloud } = store;
  const userName = (id: string) => (author && id === trip.authorId ? author.name : store.userName(id));
  const social = showAuthor || !!author;
  const others = trip.authorId !== currentUserId;
  // Same count as the trip page and recap: places, food and excursions, not flights, rides or hotels.
  const stops = recapStats(trip).stops;
  const toBook = trip.days.flatMap((d) => d.stops).filter((s) => s.booking.status === 'to_book');
  const forks = forkCounts[trip.id] ?? 0;
  const recent = recentForks[trip.id] ?? 0;
  // Shared trips carry the traveler's own word: their note and how many must dos they marked.
  // Trips still being planned (like ones made from the map) don't.
  const shared = !!trip.publishedAt;
  const note = shared ? travelerNote(trip, userName) : undefined;
  const must = shared ? reviewCounts(trip).must : 0;
  const sample = !cloud && isSampleTrip(trip.id) && !shared;
  // Your own drafts say so, and when they last changed.
  const draft = !shared && !sample && trip.members.some((m) => m.userId === currentUserId);
  const edited = draft ? editedAgo(trip.editedAt) : undefined;

  return (
    <Card style={styles.card}>
      <Link href={tripHref(trip, currentUserId)} asChild>
        <Pressable style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
          <View>
            <Gradient colors={coverFor(trip.id)} style={styles.cover}>
              <ThemedText style={styles.emoji}>{trip.coverEmoji}</ThemedText>
              <View style={[styles.coverText, styles.pushDown]}>
                <ThemedText type="caption" style={styles.coverCaption} numberOfLines={1}>
                  {trip.destination}
                </ThemedText>
                <ThemedText type="heading" style={styles.coverTitle} numberOfLines={2}>
                  {trip.title}
                </ThemedText>
              </View>
              {forks > 0 ? (
                <View style={styles.forkBadge}>
                  <ThemedText type="caption" style={styles.forkText}>
                    {`${forks} forks`}
                  </ThemedText>
                </View>
              ) : null}
            </Gradient>
            <View style={styles.body}>
              <ThemedText type="small" themeColor="textSecondary">
                {trip.days.length} days · {stops} {stops === 1 ? "stop" : "stops"}
                {edited ? ` · edited ${edited}` : ''}
              </ThemedText>
              {note ? (
                <ThemedText type="small" numberOfLines={3} accessibilityLabel={`${note.by}’s note: ${note.text}`}>
                  <ThemedText type="small" style={styles.quote}>{`“${note.text}”`}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">{` · ${note.by}`}</ThemedText>
                </ThemedText>
              ) : null}
              <View style={styles.pills}>
                {draft ? <Pill label="✎ Draft" /> : null}
                {sample ? <Pill label="Sample" /> : null}
                {must > 0 ? <Pill tone="success" label={`✓ ${must} must do${must > 1 ? 's' : ''}`} /> : null}
                {trip.members.length > 1 ? <Pill label={`${trip.members.length} travelers`} /> : null}
                {toBook.length > 0 ? <Pill tone="warning" label={`${toBook.length} to book`} /> : null}
                {trip.anchor ? <Pill tone="tint" label={`${anchorEmoji(trip.anchor.kind)} ${anchorSummary(trip.anchor)}`} /> : null}
                {trip.event ? <Pill tone="warning" label={`${trip.event.name} · ${trip.event.when}`} /> : null}
                {recent >= 5 ? <Pill tone="success" label={`Trending · ${recent} this week`} /> : null}
                {trip.publishedAt ? <Pill tone="tint" label="Published" /> : null}
                {trip.forkedFromId ? <Pill label="Forked" /> : null}
              </View>
            </View>
          </View>
        </Pressable>
      </Link>
      {social ? (
        <View style={styles.footer}>
          <View style={styles.flex}>
            <AuthorName trip={trip} author={author} />
          </View>
          {others && trip.publishedAt ? <SaveButton trip={trip} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.three, padding: 0, gap: 0, overflow: 'hidden' },
  cover: {
    minHeight: 132,
    padding: Spacing.three,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
  },
  emoji: { fontSize: 36, lineHeight: 44 },
  pushDown: { marginTop: 'auto', paddingTop: Spacing.two },
  coverText: { gap: 2 },
  coverCaption: { color: 'rgba(255,255,255,0.88)' },
  coverTitle: { color: '#fff', fontSize: 22, lineHeight: 27 },
  forkBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    backgroundColor: 'rgba(20,20,43,0.32)',
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  forkText: { color: '#fff' },
  body: { padding: Spacing.three, paddingTop: 12, gap: Spacing.two },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
    marginTop: -Spacing.one,
  },
  flex: { flex: 1, minWidth: 0 },
  quote: { fontStyle: 'italic' },
});

/** The traveler's note about the trip with their name, or on a fork that has none, the original traveler's. */
export function travelerNote(trip: Trip, userName: (id: string) => string): { text: string; by: string } | undefined {
  const own = cleanNote(trip.blurb, 600);
  if (own) return { text: own, by: userName(trip.authorId) };
  const origin = cleanNote(trip.origin?.blurb, 600);
  if (origin && trip.origin) return { text: origin, by: trip.origin.authorName };
  return undefined;
}

/** Big gradient cover for the top of a trip page. */
/** Site photos load from this site on the web, and from tripfork.app in the iOS app. */
const photoSite = process.env.EXPO_OS === 'web' ? '' : siteUrl;

/**
 * The trip's best photo for its cover: the featured cover if it has one, then
 * the first photo the author picked for the recap, then the trip's first photo.
 */
export function coverPhoto(trip: Trip): string | undefined {
  const featured = FEATURED.find((f) => f.tripId === trip.id)?.cover;
  const picked = trip.recap?.photos?.[0];
  return (
    (featured && photoSrc(featured, photoSite)) ||
    (picked && photoSrc(picked, photoSite)) ||
    tripPhotos(trip, photoSite)[0]?.src ||
    undefined
  );
}

export function TripCover({ trip, byline, children }: { trip: Trip; byline?: string; children?: ReactNode }) {
  const photo = coverPhoto(trip);
  const text = (
    <>
      {photo ? null : <ThemedText style={coverStyles.emoji}>{trip.coverEmoji}</ThemedText>}
      <ThemedText type="smallBold" style={coverStyles.caption}>
        {trip.destination}
      </ThemedText>
      <ThemedText type="subtitle" style={coverStyles.title}>
        {trip.title}
      </ThemedText>
      <ThemedText type="small" style={coverStyles.caption}>
        {dateRange(trip.startDate, trip.endDate)}
        {byline ? ` · ${byline}` : ''}
      </ThemedText>
      {children}
    </>
  );
  if (!photo) {
    return (
      <Gradient colors={coverFor(trip.id)} style={coverStyles.cover}>
        {text}
      </Gradient>
    );
  }
  return (
    <View style={[coverStyles.cover, coverStyles.photoCover]}>
      <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={`Photo from ${trip.title}`} />
      <LinearGradient
        colors={['rgba(20,20,43,0)', 'rgba(20,20,43,0.3)', 'rgba(20,20,43,0.85)']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />
      {text}
    </View>
  );
}

const coverStyles = StyleSheet.create({
  cover: { borderRadius: Radius.xl, padding: Spacing.four, gap: 4, marginTop: Spacing.two, minHeight: 210 },
  photoCover: { overflow: 'hidden', justifyContent: 'flex-end', minHeight: 300, backgroundColor: '#14142B' },
  emoji: { fontSize: 48, lineHeight: 58, marginBottom: 'auto' },
  caption: { color: 'rgba(255,255,255,0.9)' },
  title: { color: '#fff', fontSize: 32, lineHeight: 37, marginTop: Spacing.two },
});
