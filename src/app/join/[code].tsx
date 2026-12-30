/** Invite link: tripfork.app/join/<code>. Signs the visitor in if needed, then adds them to the trip. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { useAuth } from '@/data/auth';
import { useTrips } from '@/data/trip-store';

export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const auth = useAuth();
  const store = useTrips();
  const [error, setError] = useState<string | null>(null);
  const ready = store.cloud;

  useEffect(() => {
    if (!ready || !code) return;
    let cancelled = false;
    store
      .joinTrip(code)
      .then((id) => !cancelled && router.replace({ pathname: '/trip/[id]', params: { id } }))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // Join once per sign-in; the store object changes on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, code]);

  if (!auth.cloudAvailable) {
    return (
      <Screen inTabs={false} title="Join a trip">
        <ThemedText themeColor="textSecondary">Sign-in isn’t available in this version of TripFork yet.</ThemedText>
      </Screen>
    );
  }

  if (!ready) {
    return (
      <Screen inTabs={false} title="You’re invited" subtitle="Sign in or create an account to join your friends’ trip.">
        <SignInForm allowDemo={false} />
      </Screen>
    );
  }

  return (
    <Screen inTabs={false} title="Joining trip…">
      {error ? (
        <>
          <ThemedText themeColor="textSecondary">Couldn’t join: {error}</ThemedText>
          <Button label="Go to my trips" onPress={() => router.replace('/')} />
        </>
      ) : (
        <ActivityIndicator />
      )}
    </Screen>
  );
}
