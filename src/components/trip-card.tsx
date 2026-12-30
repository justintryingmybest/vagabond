import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Gradient, Pill } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { anchorEmoji, anchorSummary } from '@/lib/anchor';
import { dateRange } from '@/lib/recap';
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

export function TripCard({ trip, showAuthor = false }: { trip: Trip; showAuthor?: boolean }) {
  const { userName, forkCounts, recentForks } = useTrips();
  const stops = trip.days.reduce((n, d) => n + d.stops.length, 0);
  const toBook = trip.days.flatMap((d) => d.stops).filter((s) => s.booking.status === 'to_book');
  const forks = forkCounts[trip.id] ?? 0;
  const recent = recentForks[trip.id] ?? 0;

  return (
    <Link href={{ pathname: '/trip/[id]', params: { id: trip.id } }} asChild>
      <Pressable style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
        <Card style={styles.card}>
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
              {trip.days.length} days · {stops} stops
              {showAuthor ? ` · by ${userName(trip.authorId)}` : ''}
            </ThemedText>
            <View style={styles.pills}>
              {trip.members.length > 1 ? <Pill label={`${trip.members.length} travelers`} /> : null}
              {toBook.length > 0 ? <Pill tone="warning" label={`${toBook.length} to book`} /> : null}
              {trip.anchor ? <Pill tone="tint" label={`${anchorEmoji(trip.anchor.kind)} ${anchorSummary(trip.anchor)}`} /> : null}
              {trip.event ? <Pill tone="warning" label={`${trip.event.name} · ${trip.event.when}`} /> : null}
              {recent >= 5 ? <Pill tone="success" label={`Trending · ${recent} this week`} /> : null}
              {trip.publishedAt ? <Pill tone="tint" label="Published" /> : null}
              {trip.forkedFromId ? <Pill label="Forked" /> : null}
            </View>
          </View>
        </Card>
      </Pressable>
    </Link>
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
});

/** Big gradient cover for the top of a trip page. */
export function TripCover({ trip, byline, children }: { trip: Trip; byline?: string; children?: ReactNode }) {
  return (
    <Gradient colors={coverFor(trip.id)} style={coverStyles.cover}>
      <ThemedText style={coverStyles.emoji}>{trip.coverEmoji}</ThemedText>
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
    </Gradient>
  );
}

const coverStyles = StyleSheet.create({
  cover: { borderRadius: Radius.xl, padding: Spacing.four, gap: 4, marginTop: Spacing.two, minHeight: 210 },
  emoji: { fontSize: 48, lineHeight: 58, marginBottom: 'auto' },
  caption: { color: 'rgba(255,255,255,0.9)' },
  title: { color: '#fff', fontSize: 32, lineHeight: 37, marginTop: Spacing.two },
});
