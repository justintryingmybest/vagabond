/** "Report this trip" for public trips people found but don't belong to. */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';

const REASONS = ['Spam or scam link', 'Offensive or unsafe', 'Something else'];

export function ReportTrip({ tripId }: { tripId: string }) {
  const store = useTrips();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (!store.cloud) return null;
  if (status) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.wrap}>
        {status}
      </ThemedText>
    );
  }
  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} hitSlop={8} style={styles.wrap}>
        <ThemedText type="small" themeColor="textSecondary">
          Report this trip
        </ThemedText>
      </Pressable>
    );
  }
  return (
    <View style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary">
        What’s wrong with it?
      </ThemedText>
      <View style={styles.row}>
        {REASONS.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="button"
            hitSlop={6}
            onPress={async () => {
              try {
                await store.reportTrip(tripId, r);
                setStatus('Thanks. We’ll take a look, and trips reported by several people are hidden until then.');
              } catch (e) {
                setStatus(`Couldn’t send the report: ${(e as Error).message}`);
              }
            }}>
            <ThemedText type="smallBold" themeColor="tint">
              {r}
            </ThemedText>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setOpen(false)}>
          <ThemedText type="small" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: Spacing.four },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, marginTop: Spacing.two },
});
