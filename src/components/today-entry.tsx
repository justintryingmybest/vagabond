/** The way into a trip's Today view, for its travelers: big while the trip is on, a small link otherwise. */
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { localToday, nextStop, outcomeCounts, tripPhase } from '@/lib/outcome';
import { clock12, toMin } from '@/lib/travel';
import type { Trip } from '@/lib/types';

export function TodayEntry({ trip, compact }: { trip: Trip; compact?: boolean }) {
  const store = useTrips();
  const theme = useTheme();
  if (!trip.days.length) return null;
  const phase = tripPhase(trip, localToday());
  const open = () => router.push({ pathname: '/today/[id]', params: { id: trip.id } });

  if (phase.phase === 'during') {
    const next = nextStop(trip.days[phase.dayIndex], store.currentUserId);
    return (
      <Card style={[styles.card, { borderColor: theme.tint }]}>
        <ThemedText type="smallBold">{`🧭 Day ${phase.dayIndex + 1} of ${trip.days.length}${compact ? ` · ${trip.title}` : ''}`}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {next ? `Up next: ${next.title}${next.startTime ? ` at ${clock12(toMin(next.startTime)!)}` : ''}` : 'Everything for today is marked.'}
        </ThemedText>
        <View style={styles.row}>
          <Button label="Open Today" onPress={open} />
        </View>
      </Card>
    );
  }
  if (compact) return null;
  const counts = outcomeCounts(trip);
  const label =
    phase.phase === 'before'
      ? phase.daysToGo <= 1
        ? 'Your trip starts tomorrow. Open the Today view ›'
        : 'Preview the trip day by day ›'
      : counts.open && !counts.done && !counts.skipped && !counts.swapped
        ? 'Mark what you did, skipped or swapped ›'
        : 'What really happened, day by day ›';
  return (
    <Pressable accessibilityRole="link" onPress={open} hitSlop={6} style={styles.link}>
      <ThemedText type="smallBold" themeColor="tint">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, marginTop: Spacing.three },
  row: { flexDirection: 'row' },
  link: { marginTop: Spacing.three },
});
