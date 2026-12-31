/**
 * Planning a trip together, in three steps:
 * 1. Who's coming? Share one invite link, see who has joined and answered,
 *    and (organizer) set each friend to "can edit" or "suggest".
 * 2. When can everyone go? Everyone's free days on one calendar, and the
 *    best stretches of days. The organizer, or anyone who can edit, picks.
 * 3. Plan it: what the group asked for, blended, then suggested itineraries
 *    on the Plan tab, or the shared draft once there is one.
 * Each traveler can add or change their own answers on any step.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AnswersForm,
  DraftBar,
  GroupCalendar,
  PeopleList,
  TextLink,
  WindowCard,
} from '@/components/group-ui';
import { Screen } from '@/components/screen';
import { tripPowers } from '@/components/shared-draft';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAccountGate } from '@/data/account-gate';
import { DEMO_INVITE, useTrips } from '@/data/trip-store';
import { useGroupPlan } from '@/data/use-group';
import { BUDGET_NAME, budgetSign } from '@/lib/budget';
import { daysBetween, rangeLabel } from '@/lib/calendar';
import { bestWindows, blendedInterests, groupPace, INTEREST_WORD, PACE_NAME, roughTiming } from '@/lib/group';
import { shareLink } from '@/lib/share';
import type { Trip } from '@/lib/types';

type Step = 1 | 2 | 3;

export default function GroupScreen() {
  const { id, step } = useLocalSearchParams<{ id: string; step?: string }>();
  const store = useTrips();
  const trip = store.getTrip(id);
  if (!trip || !trip.members.some((m) => m.userId === store.currentUserId)) {
    return (
      <Screen inTabs={false} title={store.loading ? 'Loading…' : 'Trip not found'}>
        <ThemedText themeColor="textSecondary">{store.loading ? 'One moment.' : 'Only people on this trip can plan it.'}</ThemedText>
      </Screen>
    );
  }
  const first = Number(step) === 2 ? 2 : Number(step) === 3 ? 3 : 1;
  return <GroupPlanner trip={trip} initialStep={first as Step} />;
}

function GroupPlanner({ trip, initialStep }: { trip: Trip; initialStep: Step }) {
  const store = useTrips();
  const needAccount = useAccountGate();
  const me = store.currentUserId;
  const powers = tripPowers(trip, me);
  const [step, setStep] = useState<Step>(initialStep);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const { plan, error, reload } = useGroupPlan(trip);
  const mine = plan.people.find((p) => p.userId === me);
  const name = store.userName;
  const answered = plan.people.filter((p) => p.answered);
  const hasPlan = trip.days.some((d) => d.stops.some((s) => !s.homeTravel));

  // The invite link, for people who can edit. Needs an account.
  useEffect(() => {
    if (!store.cloud || !powers.canEdit) return;
    let live = true;
    store
      .inviteLink(trip.id)
      .then((l) => live && setLink(l))
      .catch((e: Error) => live && setStatus(`Couldn’t make an invite link: ${e.message}`));
    return () => {
      live = false;
    };
    // Once per trip; the store object changes on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.cloud, trip.id, powers.canEdit]);

  const header = (n: Step) => (
    <View style={styles.stepRow}>
      <Pill label={`Step ${n} of 3`} />
      <View style={styles.flex} />
      {([1, 2, 3] as Step[]).filter((s) => s !== n).map((s) => (
        <TextLink key={s} label={s === 1 ? 'Who' : s === 2 ? 'When' : 'Plan'} onPress={() => setStep(s)} />
      ))}
    </View>
  );

  const myAnswers = (
    <>
      <SectionTitle>Your dates and wishes</SectionTitle>
      {editing || !mine?.answered ? (
        <AnswersForm
          initial={plan.mine}
          startMonth={trip.roughMonth ?? (trip.days.length ? trip.startDate.slice(0, 7) : undefined)}
          submitLabel={mine?.answered ? 'Save' : 'Add my answers'}
          footnote="Your budget is never shown to anyone. Your dealbreaker shows without your name."
          onSubmit={async (a) => {
            await store.saveAnswers(trip.id, a);
            setEditing(false);
            reload();
          }}
        />
      ) : (
        <Card>
          <ThemedText type="small">
            {mine.freeDays.length} free {mine.freeDays.length === 1 ? 'day' : 'days'}
            {mine.home ? ` · leaving from ${mine.home}` : ''}
            {mine.pace ? ` · ${PACE_NAME[mine.pace].toLowerCase()} pace` : ''}
            {mine.interests.length ? ` · into ${mine.interests.map((i) => INTEREST_WORD[i]).join(', ')}` : ''}
          </ThemedText>
          {mine.mustDo ? <ThemedText type="small">Must-do: {mine.mustDo}</ThemedText> : null}
          <TextLink label="Change my answers" onPress={() => setEditing(true)} />
        </Card>
      )}
    </>
  );

  // Step 1 ----------------------------------------------------------------------
  if (step === 1) {
    const invite = async () => {
      setStatus(null);
      if (needAccount('invite')) return;
      if (!store.cloud) {
        setStatus('Invite links work once you have an account. You can still preview what friends see.');
        return;
      }
      try {
        const l = link ?? (await store.inviteLink(trip.id));
        if (l) {
          setLink(l);
          setStatus((await shareLink(l, `Plan ${trip.title} with me on TripFork`)) ?? 'Invite link shared.');
        }
      } catch (e) {
        setStatus(`Couldn’t share the link: ${(e as Error).message}`);
      }
    };
    return (
      <Screen inTabs={false} title="Who’s coming?" subtitle="Send one link to your group chat. Friends add their dates and what they’re into, and we plan around everyone.">
        {header(1)}
        <DraftBar text={`✎ Draft · ${trip.title} · only people you invite can see it`} />
        {powers.canEdit ? (
          <Card>
            {link ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {link.replace(/^https?:\/\//, '')}
              </ThemedText>
            ) : null}
            <Button label="Share to group chat" onPress={invite} />
            <ThemedText type="small" themeColor="textSecondary">
              {store.cloud
                ? 'The link works for 14 days. Friends who open it see only the trip’s name, rough timing and first names until they join.'
                : 'Friends who open the link see only the trip’s name, rough timing and first names until they join.'}
            </ThemedText>
            <View style={styles.row}>
              {!store.cloud ? <TextLink label="Preview what friends see ›" onPress={() => router.push({ pathname: '/join/[code]', params: { code: DEMO_INVITE } })} /> : null}
              {store.cloud && powers.isOwner && link ? (
                <TextLink
                  label="Sent it to the wrong person? Reset the link"
                  onPress={async () => {
                    try {
                      const l = await store.resetInvite(trip.id);
                      setLink(l);
                      setStatus('Old invite links no longer work. Share the new one.');
                    } catch (e) {
                      setStatus(`Couldn’t reset the link: ${(e as Error).message}`);
                    }
                  }}
                />
              ) : null}
            </View>
            {status ? <ThemedText type="small">{status}</ThemedText> : null}
          </Card>
        ) : null}

        <SectionTitle>{`Travelers · ${trip.members.length}`}</SectionTitle>
        <PeopleList
          members={trip.members}
          people={plan.people}
          name={name}
          me={me}
          canSetRoles={powers.isOwner}
          onRole={(userId, role) => store.setMemberRole(trip.id, userId, role).catch((e: Error) => setStatus(e.message))}
        />
        {powers.isOwner && trip.members.length > 1 ? (
          <ThemedText type="small" themeColor="textSecondary">
            “Can edit” changes the plan. “Suggest” adds ideas and votes, and you or an editor puts them in.
          </ThemedText>
        ) : null}
        {error ? <ThemedText type="small" themeColor="warning">{error}</ThemedText> : null}

        {myAnswers}

        <View style={styles.cta}>
          <Button label="Next: find dates" onPress={() => setStep(2)} />
          {trip.members.length < 2 && !hasPlan ? (
            <TextLink label="Skip, I’m planning solo" onPress={() => router.push({ pathname: '/plan', params: { group: trip.id } })} />
          ) : null}
        </View>
      </Screen>
    );
  }

  // Step 2 ----------------------------------------------------------------------
  if (step === 2) {
    const total = trip.members.length;
    const set = !trip.roughMonth && trip.days.length > 0;
    const windows = bestWindows(plan.people, {
      from: new Date().toISOString().slice(0, 10),
      ...(hasPlan ? { length: daysBetween(trip.startDate, trip.endDate) + 1 } : {}),
    });
    const homes = (going: string[]) => {
      const codes = [...new Set(plan.people.filter((p) => going.includes(p.userId) && p.home).map((p) => p.home!))];
      return codes.length ? `flights from ${codes.join(' & ')}` : undefined;
    };
    const use = (start: string, end: string) => {
      setStatus(null);
      try {
        store.setTripDates(trip.id, start, end);
        setStep(3);
      } catch (e) {
        setStatus((e as Error).message);
      }
    };
    return (
      <Screen inTabs={false} title="When can everyone go?" subtitle={`${answered.length} of ${total} have added their free days.`}>
        {header(2)}
        <DraftBar text={`✎ Draft · ${total} ${total === 1 ? 'traveler' : 'travelers'} · ${set ? rangeLabel(trip.startDate, trip.endDate) : roughTiming(trip)}`} />
        <GroupCalendar key={windows[0]?.start ?? 'none'} people={plan.people} name={name} best={windows[0]} startMonth={trip.roughMonth} />
        {windows.length ? (
          <>
            <SectionTitle>Best options</SectionTitle>
            {windows.map((w, i) => (
              <WindowCard
                key={w.start}
                w={w}
                total={total}
                name={name}
                homes={homes(w.going)}
                best={i === 0}
                onUse={powers.canChangePlan && i > 0 ? () => use(w.start, w.end) : undefined}
              />
            ))}
          </>
        ) : (
          <Card>
            <ThemedText type="small" themeColor="textSecondary">
              {answered.length
                ? 'No days line up yet. Ask friends to mark a few more, or pick dates yourself on the Plan tab.'
                : 'Nobody has marked free days yet. Add yours below, then share the link.'}
            </ThemedText>
          </Card>
        )}
        {!mine?.answered || editing ? myAnswers : null}
        <View style={styles.cta}>
          {windows[0] && powers.canChangePlan ? (
            <Button label={`Use ${rangeLabel(windows[0].start, windows[0].end)}`} onPress={() => use(windows[0].start, windows[0].end)} />
          ) : (
            <Button label="Next: plan it" onPress={() => setStep(3)} />
          )}
          {status ? <ThemedText type="small" themeColor="warning">{status}</ThemedText> : null}
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {powers.canChangePlan
              ? 'Everyone sees the new dates as soon as you pick them.'
              : `${name(trip.authorId)} or someone who can edit picks the dates.`}
          </ThemedText>
        </View>
      </Screen>
    );
  }

  // Step 3 ----------------------------------------------------------------------
  const interests = blendedInterests(plan.people);
  const pace = groupPace(plan.people);
  const musts = plan.people.filter((p) => p.mustDo);
  const homes = [...new Set(plan.people.map((p) => p.home).filter(Boolean))];
  return (
    <Screen inTabs={false} title="Plan it together" subtitle="What the group asked for, blended into one plan.">
      {header(3)}
      <DraftBar text={`✎ Draft · ${trip.days.length && !trip.roughMonth ? rangeLabel(trip.startDate, trip.endDate) : roughTiming(trip)}`} />
      <Card>
        <Fact label="Interests" value={interests.length ? interests.map((i) => INTEREST_WORD[i]).join(', ') : 'Nobody has picked any yet'} />
        <Fact label="Pace" value={pace ? `${PACE_NAME[pace.pace]} (${pace.count} of ${pace.of} asked)` : 'Not set'} />
        <Fact
          label="Budget"
          value={plan.budget ? `${budgetSign(plan.budget)} ${BUDGET_NAME[plan.budget]}, the level that fits everyone (${plan.budgetCount} gave one)` : 'Nobody has set one yet'}
        />
        {homes.length ? <Fact label="Leaving from" value={homes.join(', ')} /> : null}
        {musts.length ? <Fact label="Must-dos" value={musts.map((p) => `${p.mustDo} (${name(p.userId)})`).join('; ')} /> : null}
        {plan.avoid.length ? <Fact label="Avoid" value={`${plan.avoid.join('; ')} (shared without names)`} /> : null}
      </Card>
      {myAnswers}
      <View style={styles.cta}>
        {powers.canChangePlan && !hasPlan ? (
          <Button label="Suggest itineraries for the group" onPress={() => router.push({ pathname: '/plan', params: { group: trip.id } })} />
        ) : null}
        <Button
          variant={powers.canChangePlan && !hasPlan ? 'secondary' : 'primary'}
          label="Open the shared draft"
          onPress={() => router.push({ pathname: '/trip/[id]', params: { id: trip.id } })}
        />
        {!powers.canChangePlan && !hasPlan ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {name(trip.authorId)} turns this into a plan. You’ll be able to suggest stops and vote on it.
          </ThemedText>
        ) : null}
      </View>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.factLabel}>
        {label}
      </ThemedText>
      <ThemedText type="small" style={styles.flex}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginBottom: Spacing.two },
  cta: { marginTop: Spacing.four, gap: Spacing.two },
  fact: { flexDirection: 'row', gap: Spacing.two },
  factLabel: { width: 96 },
});
