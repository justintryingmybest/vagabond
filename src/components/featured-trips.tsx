/** "Featured trips" at the top of Discover: hand-picked trips with their own photos, ordered by interests. */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { travelerNote, tripHref } from '@/components/trip-card';
import { Pill, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { FEATURED } from '@/data/featured';
import { useOnScreen, type ViewRef } from '@/hooks/use-on-screen';
import { useTrips } from '@/data/trip-store';
import { INTEREST_LABEL, INTERESTS, loadVisitorInterests, rankFeatured, saveVisitorInterests, type RankedFeature } from '@/lib/featured';
import { photoSrc, tripPhotos } from '@/lib/photos';
import { dateRange } from '@/lib/recap';
import { reviewCounts } from '@/lib/review';
import { slideshowPhotos } from '@/lib/slideshow';
import { photoUploadsBase, siteUrl } from '@/lib/supabase-config';
import type { Interest, Trip } from '@/lib/types';

/** Site photos load from this site on the web, and from tripfork.app in the iOS app. */
const photoSite = process.env.EXPO_OS === 'web' ? '' : siteUrl;

export function FeaturedTrips() {
  const store = useTrips();
  // Visitors use the demo's stand-in profile, whose interests aren't theirs:
  // use only what they pick here (kept on the device). Signed-in people use their profile.
  const [visitorPicks, setVisitorPicks] = useState<Interest[] | null>(() => (store.cloud ? null : loadVisitorInterests()));
  const interests = store.cloud ? store.me.interests : (visitorPicks ?? []);

  const toggle = (i: Interest) => {
    const next = interests.includes(i) ? interests.filter((x) => x !== i) : [...interests, i];
    if (!store.cloud) {
      setVisitorPicks(next);
      saveVisitorInterests(next);
    }
    // Keeps Plan's suggestions in step with what they picked.
    store.updateMe({ interests: next });
  };

  const ranked = useMemo(
    () =>
      rankFeatured(FEATURED, interests)
        .map((r) => ({ ...r, trip: store.getTrip(r.entry.tripId) }))
        .filter((r): r is RankedFeature & { trip: Trip } => !!r.trip && r.trip.visibility === 'public' && !!r.trip.publishedAt),
    [interests, store],
  );
  if (!ranked.length) return null;

  return (
    <View>
      <SectionTitle>Featured trips</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary" style={styles.prompt}>
        {interests.length
          ? 'Picked for what you love. Change it any time:'
          : 'What do you love on a trip? Pick a few and we’ll put the best fits first.'}
      </ThemedText>
      <View style={styles.pills}>
        {INTERESTS.map((i) => {
          const on = interests.includes(i);
          return (
            <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} hitSlop={4} onPress={() => toggle(i)}>
              <Pill label={INTEREST_LABEL[i]} tone={on ? 'tint' : 'neutral'} />
            </Pressable>
          );
        })}
      </View>
      {ranked.map((r, i) => (
        <FeaturedCard key={r.entry.tripId} trip={r.trip} feature={r} offset={i * 1500} />
      ))}
    </View>
  );
}

/** Time each photo stays up, and the crossfade between them. */
const SLIDE_MS = 4500;
const FADE_MS = 900;

/**
 * Slideshow through the trip's photos, starting on the cover. Runs only while
 * the card is on screen, loads each photo just before it's shown, and holds
 * on the current photo for people who have reduced motion turned on.
 */
function useSlideshow(photos: string[], offset: number) {
  const ref = useRef<ViewRef>(null);
  const onScreen = useOnScreen(ref);
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const run = onScreen && !reduced && photos.length > 1;

  useEffect(() => {
    if (!run) return;
    const next = (n: number) => (n + 1) % photos.length;
    void Image.prefetch(photos[next(i)]).catch(() => {});
    // Cards are staggered so they don't all change at once.
    const t = setTimeout(() => setI(next), SLIDE_MS + (i === 0 ? offset : 0));
    return () => clearTimeout(t);
  }, [run, i, photos, offset]);

  return { ref, src: photos[i] ?? null, index: i };
}

function FeaturedCard({ trip, feature, offset }: { trip: Trip; feature: RankedFeature; offset: number }) {
  const { userName, currentUserId } = useTrips();
  const photos = useMemo(
    () => slideshowPhotos(photoSrc(feature.entry.cover, photoSite), tripPhotos(trip, photoSite, photoUploadsBase).map((p) => p.src)),
    [feature.entry.cover, trip],
  );
  const { ref, src, index } = useSlideshow(photos, offset);
  // The traveler's own note wins; the editor's one-liner is the fallback and isn't credited to them.
  const note = travelerNote(trip, userName);
  const must = reviewCounts(trip).must;
  return (
    <Link href={tripHref(trip, currentUserId)} asChild>
      <Pressable
        accessibilityLabel={`${trip.title}. ${feature.reason}.`}
        style={({ pressed }) => ({
          opacity: pressed ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        })}>
        <View ref={ref} style={styles.card}>
          {src ? (
            <Image
              source={{ uri: src }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={{ duration: index === 0 ? 150 : FADE_MS, effect: 'cross-dissolve' }}
            />
          ) : null}
          <LinearGradient
            colors={['rgba(20,20,43,0)', 'rgba(20,20,43,0.25)', 'rgba(20,20,43,0.85)']}
            locations={[0, 0.4, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.reason}>
            <ThemedText type="caption" style={styles.reasonText}>
              {feature.matched ? '♥ ' : ''}
              {feature.reason}
            </ThemedText>
          </View>
          <View style={styles.text}>
            <ThemedText type="caption" style={styles.caption} numberOfLines={1}>
              {trip.destination} · {dateRange(trip.startDate, trip.endDate)}
            </ThemedText>
            <ThemedText type="heading" style={styles.title} numberOfLines={2}>
              {trip.title}
            </ThemedText>
            {note ? (
              <ThemedText type="small" style={[styles.blurb, styles.quote]} numberOfLines={3} accessibilityLabel={`${note.by}’s note: ${note.text}`}>
                {`“${note.text}”`}
              </ThemedText>
            ) : (
              <ThemedText type="small" style={styles.blurb} numberOfLines={2}>
                {feature.entry.blurb}
              </ThemedText>
            )}
            <ThemedText type="caption" style={styles.caption}>
              {[`${trip.days.length} days`, must ? `✓ ${must} must do${must > 1 ? 's' : ''}` : '', `${note && note.by !== userName(trip.authorId) ? `note by ${note.by} · ` : ''}by ${userName(trip.authorId)}`].filter(Boolean).join(' · ')}
            </ThemedText>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  prompt: { marginBottom: Spacing.two },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  card: {
    minHeight: 260,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    marginBottom: Spacing.three,
    backgroundColor: '#14142B',
    padding: Spacing.three,
    justifyContent: 'space-between',
  },
  reason: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  reasonText: { color: '#14142B', fontWeight: '700' },
  text: { gap: 3, paddingTop: Spacing.five },
  caption: { color: 'rgba(255,255,255,0.88)' },
  title: { color: '#fff', fontSize: 22, lineHeight: 27 },
  blurb: { color: 'rgba(255,255,255,0.95)' },
  quote: { fontStyle: 'italic' },
});
