/**
 * Invite link: tripfork.app/join/<code>. Shows only the trip's name, rough
 * timing and the first names of the people on it, then lets the friend add
 * their free days and wishes before making an account. The answers wait on
 * this device until they've signed in and joined, then go to the group.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AnswersForm, AvatarStack, TextLink } from '@/components/group-ui';
import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Gradient } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/data/auth';
import type { InvitePreview } from '@/data/group-api';
import { DEMO_INVITE, useTrips } from '@/data/trip-store';
import { loadPendingAnswers, savePendingAnswers } from '@/data/use-group';
import { previewTiming, type PlanAnswers } from '@/lib/group';

type Stage = 'answer' | 'account' | 'joining' | 'demo-done';

export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const auth = useAuth();
  const store = useTrips();
  const demo = code === DEMO_INVITE && !store.cloud;
  const [preview, setPreview] = useState<InvitePreview | null | undefined>(undefined);
  const [stage, setStage] = useState<Stage>('answer');
  const [error, setError] = useState<string | null>(null);
  const joined = useRef(false);
  const [pending] = useState(() => (code ? loadPendingAnswers(code) : undefined));

  useEffect(() => {
    if (!code || (!auth.cloudAvailable && !demo)) return;
    let live = true;
    store
      .invitePreview(code)
      .then((p) => live && setPreview(p))
      .catch((e: Error) => {
        if (!live) return;
        setError(e.message);
        setPreview(null);
      });
    return () => {
      live = false;
    };
    // Once per link and account; the store object changes on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, store.cloud, demo, auth.cloudAvailable]);

  async function join(answers: PlanAnswers | undefined) {
    if (joined.current || !code) return;
    joined.current = true;
    setStage('joining');
    try {
      const id = await store.joinTrip(code);
      if (answers) await store.saveAnswers(id, answers);
      savePendingAnswers(code, undefined);
      router.replace({ pathname: '/group/[id]', params: { id } });
    } catch (e) {
      joined.current = false;
      setError((e as Error).message);
      setStage('answer');
    }
  }

  // Back from signing up (or already signed in when they tapped Join): join now.
  useEffect(() => {
    if (stage === 'account' && store.cloud) {
      const t = setTimeout(() => join(loadPendingAnswers(code!)), 0);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, store.cloud]);

  if (!auth.cloudAvailable && !demo) {
    return (
      <Screen inTabs={false} title="Join a trip">
        <ThemedText themeColor="textSecondary">Sign-in isn’t available in this version of TripFork yet.</ThemedText>
      </Screen>
    );
  }

  if (preview === undefined) {
    return (
      <Screen inTabs={false} title="You’re invited">
        <ActivityIndicator />
      </Screen>
    );
  }

  if (!preview) {
    return (
      <Screen inTabs={false} title="This link doesn’t work">
        <ThemedText themeColor="textSecondary">{error ?? 'It may have expired or been reset. Ask your friend for a new one.'}</ThemedText>
        <Button label="Go to TripFork" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const others = preview.people.filter((p) => p !== preview.organizer);
  const names = [preview.organizer, ...others];
  const whoIn =
    names.length === 1
      ? `${names[0]} is in`
      : names.length <= 4
        ? `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]} are in`
        : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more are in`;
  const hero = (
    <Gradient colors={['#1FA2B8', Brand.lagoon]} style={styles.hero}>
      <View style={styles.heroRow}>
        <AvatarStack names={names} size={26} />
        <ThemedText type="small" style={styles.heroSmall}>
          {whoIn}
        </ThemedText>
      </View>
      <ThemedText type="small" style={styles.heroSmall}>
        {preview.coverEmoji} {[preview.destination, previewTiming(preview.roughMonth, preview.startDate)].filter(Boolean).join(' · ')}
      </ThemedText>
      <ThemedText type="subtitle" style={styles.heroTitle}>
        {preview.organizer} invited you to plan {preview.title}
      </ThemedText>
    </Gradient>
  );

  if (stage === 'demo-done') {
    return (
      <Screen inTabs={false} hero={hero}>
        <Card>
          <ThemedText type="smallBold">That’s what your friends see.</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            This was a preview, so nothing was saved. With an account, their answers go straight to the group’s calendar and plan.
          </ThemedText>
          <Button label="See the group’s dates" onPress={() => router.replace({ pathname: '/group/[id]', params: { id: 't-lisbon', step: '2' } })} />
        </Card>
      </Screen>
    );
  }

  if (stage === 'account' && !store.cloud) {
    return (
      <Screen inTabs={false} title="Last step" subtitle="Add a name and email so the group knows it’s you. Your answers are saved on this device and go to the group as soon as you’re in.">
        <SignInForm allowDemo={false} initialMode="signUp" />
      </Screen>
    );
  }

  if (stage !== 'answer') {
    return (
      <Screen inTabs={false} title="Joining trip…">
        <ActivityIndicator />
      </Screen>
    );
  }

  return (
    <Screen inTabs={false} hero={hero}>
      {error ? <ThemedText type="small" themeColor="warning">{error}</ThemedText> : null}
      <AnswersForm
        initial={pending}
        startMonth={preview.roughMonth ?? preview.startDate?.slice(0, 7)}
        submitLabel="Join the trip"
        footnote={
          store.cloud
            ? 'Your budget is never shown to the group. Your dealbreaker shows without your name.'
            : 'Next you’ll add a name and email so the group knows it’s you. Your budget is never shown to the group, and your dealbreaker shows without your name.'
        }
        onSubmit={async (a) => {
          if (demo) return setStage('demo-done');
          savePendingAnswers(code!, a);
          if (store.cloud) await join(a);
          else setStage('account');
        }}
      />
      <View style={styles.skip}>
        <TextLink
          label="Join without answering for now"
          onPress={() => {
            if (demo) return setStage('demo-done');
            savePendingAnswers(code!, undefined);
            if (store.cloud) void join(undefined);
            else setStage('account');
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: Radius.xl, padding: Spacing.three, gap: Spacing.two, marginTop: Spacing.two },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  heroSmall: { color: '#fff', opacity: 0.92 },
  heroTitle: { color: '#fff', fontSize: 26, lineHeight: 30 },
  skip: { alignItems: 'center', marginTop: Spacing.three },
});
