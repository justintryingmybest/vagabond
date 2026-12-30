/** "You're trying TripFork" strip for visitors who aren't signed in. */
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/data/auth';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';

export function VisitorBanner() {
  const auth = useAuth();
  const store = useTrips();
  const theme = useTheme();
  if (store.cloud) return null;
  const canSignUp = auth.cloudAvailable;
  return (
    <View style={[styles.wrap, { backgroundColor: theme.tintSoft }]}>
      <ThemedText type="small" style={styles.flex}>
        {canSignUp
          ? store.carried
            ? 'You’re trying TripFork. Your trips are kept on this device. Sign up to save them to your account.'
            : 'You’re trying TripFork. Sign up to save your trips.'
          : 'You’re trying TripFork with sample trips.'}
      </ThemedText>
      {canSignUp ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'signUp' } })}>
            <ThemedText type="smallBold" themeColor="tint">
              Sign up
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'signIn' } })}>
            <ThemedText type="small" themeColor="textSecondary">
              Sign in
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginBottom: Spacing.three,
  },
  flex: { flex: 1, minWidth: 200 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});
