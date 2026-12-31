/**
 * Sign in or create an account. Visitors land in the app first and come here
 * when they want to save, publish or plan with friends; `reason` says which.
 */
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Hero } from '@/components/hero';
import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';
import { ThemedText } from '@/components/themed-text';
import { LogoMark } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';

/** Why the app asked for an account. Unknown values fall back to the default. */
const REASONS: Record<string, string> = {
  publish: 'Create a free account to publish your trip, so anyone with the link can see it and fork it.',
  invite: 'Create a free account to invite friends. They can join your trip and plan it with you.',
  photos: 'Create a free account to add photos of what you ordered. They’re shown with your rating, and travelers who fork your trip see them too.',
  ask: 'Create a free account to ask travelers about their trips. Answers show on the trip for everyone.',
  save: 'Create a free account to keep your trips on every device and plan them with friends.',
};

export default function SignInScreen() {
  const { reason, mode } = useLocalSearchParams<{ reason?: string; mode?: string }>();
  const { carried } = useTrips();
  const body =
    (reason && Object.hasOwn(REASONS, reason) ? REASONS[reason] : undefined) ??
    'Plan with friends, share a recap of where you went, and fork the trips other people loved.';
  return (
    <Screen inTabs={false}>
      <View style={styles.brand}>
        <LogoMark size={44} />
        <ThemedText type="subtitle" style={styles.word}>
          TripFork
        </ThemedText>
      </View>
      <Hero title="Trips worth copying." body={body} />
      {carried ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.carried}>
          {`The ${carried === 1 ? 'trip' : `${carried} trips`} you made while trying TripFork will move into your account.`}
        </ThemedText>
      ) : null}
      <SignInForm initialMode={mode === 'signIn' || (!reason && mode !== 'signUp') ? 'signIn' : 'signUp'} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three, marginBottom: Spacing.three },
  word: { fontSize: 30, lineHeight: 36 },
  carried: { marginTop: Spacing.three },
});
