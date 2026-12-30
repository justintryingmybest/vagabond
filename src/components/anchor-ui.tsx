/** The "Built around" card for a trip's fixed event (a wedding, a concert), with clash warnings. */
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { anchorEmoji, anchorWarnings, eventDate } from '@/lib/anchor';
import type { Trip } from '@/lib/types';

export function AnchorCard({ trip, me, showWarnings = true }: { trip: Trip; me?: string; showWarnings?: boolean }) {
  const theme = useTheme();
  const a = trip.anchor;
  if (!a) return null;
  const warnings = showWarnings ? anchorWarnings(trip, me) : [];
  const time = a.startTime ? (a.endTime ? `${a.startTime} to ${a.endTime}` : a.startTime) : undefined;
  return (
    <Card style={[styles.card, { borderColor: theme.tint }]}>
      <View style={styles.head}>
        <ThemedText style={styles.emoji}>{anchorEmoji(a.kind)}</ThemedText>
        <View style={styles.flex}>
          <ThemedText type="small" themeColor="textSecondary">
            Built around
          </ThemedText>
          <ThemedText type="smallBold">{a.title}</ThemedText>
        </View>
        <Pill tone="tint" label="🔒 Fixed" />
      </View>
      <ThemedText type="small">{[eventDate(a.date), time].filter(Boolean).join(' · ')}</ThemedText>
      {a.venue || a.area ? (
        <ThemedText type="small" themeColor="textSecondary">
          {[a.venue, a.area].filter(Boolean).join(', ')}
        </ThemedText>
      ) : null}
      {warnings.map((w) => (
        <ThemedText key={`${w.kind}-${w.stopId ?? ''}`} type="small" style={{ color: theme.warning }}>
          {`⚠️ ${w.message}`}
        </ThemedText>
      ))}
      {showWarnings ? (
        <ThemedText type="small" themeColor="textSecondary">
          {warnings.length === 0
            ? 'Weather swaps and suggestions plan around it, so it never moves.'
            : 'It stays put, so change the other plans around it.'}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, marginTop: Spacing.three, gap: Spacing.one },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  emoji: { fontSize: 26, lineHeight: 32 },
  flex: { flex: 1 },
});
