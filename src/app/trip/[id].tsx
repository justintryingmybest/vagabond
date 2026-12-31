import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AnchorCard } from '@/components/anchor-ui';
import { BackToDrafts, DraftStatus, PublishCard } from '@/components/draft-ui';
import { TripOverviewMap, useTripMapNav, type TripMapNav } from '@/components/map/trip-overview-map';
import { AuthorName, TravelerRow } from '@/components/social-ui';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { CostEditor, DayCostText, StopMeta, TripFitCard } from '@/components/price-ui';
import { ReportTrip } from '@/components/report-trip';
import { TripQuestions } from '@/components/trip-questions';
import { Blurb, BlurbEditor, ReviewEditor, TravelerReview, type PhotoMode } from '@/components/review-ui';
import { ForkNoteCard, ForkTree, MixedFromLine, PieceCreditLine, TakeLink } from '@/components/pieces-ui';
import { TripCover } from '@/components/trip-card';
import { TravelLine, DayTravelSummary } from '@/components/travel-ui';
import { TodayEntry } from '@/components/today-entry';
import { OutcomePill } from '@/components/today-ui';
import { TripRecap } from '@/components/trip-recap';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useAccountGate } from '@/data/account-gate';
import { useAuth } from '@/data/auth';
import { isSampleTrip, tripLink, useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { useDailyWeather } from '@/hooks/use-weather';
import { skyLabel, toF, type DailyWeather } from '@/integrations/weather';
import { canUploadPhotos } from '@/lib/photo-upload';
import { balances, expensesFromBookings, formatMoney, settleUp } from '@/lib/costs';
import { centroid } from '@/lib/geo';
import { canTakeStop } from '@/lib/pieces';
import { dayCost, pricedLegs, stopFacts, travelCosts, tripCurrency, tripFit, type PriceView } from '@/lib/prices';
import { showsPageRecap } from '@/lib/recap';
import { REVIEW_NOTE_MAX, TRIP_BLURB_MAX } from '@/lib/review';
import type { Stop, Trip } from '@/lib/types';
import { linkHost, safeUrl } from '@/lib/safe-url';
import { shareLink } from '@/lib/share';
import { dayTravel, tripLegs, type Leg } from '@/lib/travel';
import { dayColor } from '@/lib/trip-map';
import { weatherTips } from '@/lib/weather-advice';

export default function TripScreen() {
  // `note`: a one-off message from the screen that made the trip, e.g. photos an import couldn't save.
  const { id, note } = useLocalSearchParams<{ id: string; note?: string }>();
  const store = useTrips();
  const trip = store.getTrip(id);

  if (!trip && store.loading) {
    return (
      <Screen inTabs={false} title="Loading trip…">
        <ThemedText themeColor="textSecondary">One moment.</ThemedText>
      </Screen>
    );
  }

  if (!trip) {
    return (
      <Screen inTabs={false} title="Trip not found">
        <ThemedText themeColor="textSecondary">This trip may have been deleted.</ThemedText>
      </Screen>
    );
  }

  return <TripPage trip={trip} note={note} />;
}

function TripPage({ trip, note }: { trip: Trip; note?: string }) {
  const store = useTrips();
  const auth = useAuth();
  const needAccount = useAccountGate();
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [inviteShown, setInviteShown] = useState(false);
  const nav = useTripMapNav(trip);
  const isMember = trip.members.some((m) => m.userId === store.currentUserId);
  const isOwner = trip.authorId === store.currentUserId;
  const canEdit = trip.members.some(
    (m) => m.userId === store.currentUserId && (m.role === 'owner' || m.role === 'editor'),
  );
  const source = trip.forkedFromId ? store.getTrip(trip.forkedFromId) : undefined;
  const recap = showsPageRecap(trip);
  const authorHandle = store.users.find((u) => u.id === trip.authorId)?.handle ?? 'traveler';
  const sample = !store.cloud && isSampleTrip(trip.id);
  const publish = () => {
    if (!needAccount('publish')) store.publish(trip.id);
  };

  return (
    <Screen
      inTabs={false}
      visitorBanner
      hero={<TripCover trip={trip} />}
      aside={<TripOverviewMap trip={trip} nav={nav} me={isMember ? store.currentUserId : undefined} height={560} />}>
      <Stack.Screen options={{ title: trip.destination }} />

      {source ? (
        <View style={[styles.gapTop, styles.inline]}>
          <ThemedText type="small" themeColor="textSecondary">{`Forked from “${source.title}”`}</ThemedText>
          <AuthorName trip={source} />
        </View>
      ) : null}
      <MixedFromLine trip={trip} />

      {trip.publishedAt && !isMember ? <TravelerRow trip={trip} /> : null}
      {note ? (
        <ThemedText type="small" themeColor="warning" style={styles.gapTop}>
          {note.slice(0, 200)}
        </ThemedText>
      ) : null}
      {isMember && !trip.publishedAt ? (
        <DraftStatus
          trip={trip}
          cloud={store.cloud}
          sample={sample}
          onSignUp={auth.cloudAvailable ? () => router.push({ pathname: '/sign-in', params: { mode: 'signUp' } }) : undefined}
        />
      ) : null}

      {isMember ? <TodayEntry trip={trip} /> : null}

      {recap ? <TripRecap trip={trip} handle={authorHandle} role={isOwner ? 'owner' : isMember ? 'member' : 'visitor'} /> : null}

      <View style={styles.actions}>
        {trip.publishedAt && !isMember && !recap ? (
          <Button
            label="Fork this trip"
            onPress={() => {
              router.push({ pathname: '/fork/[id]', params: { id: trip.slug ?? trip.id } });
            }}
          />
        ) : null}
        {trip.publishedAt && !isMember ? (
          <Button
            variant="secondary"
            label="Take some days"
            onPress={() => router.push({ pathname: '/take/[id]', params: { id: trip.slug ?? trip.id } })}
          />
        ) : null}
        {(store.cloud || auth.cloudAvailable) && canEdit ? (
          <Button
            variant="secondary"
            label="Invite friends"
            onPress={async () => {
              if (needAccount('invite')) return;
              try {
                const link = await store.inviteLink(trip.id);
                if (link) {
                  const status = await shareLink(link, `Plan ${trip.title} with me on TripFork`);
                  setShareStatus(`${status ?? 'Invite link shared'}. Anyone with the link can join and edit this trip for 14 days.`);
                  setInviteShown(true);
                }
              } catch (e) {
                setShareStatus(`Couldn’t make an invite link: ${(e as Error).message}`);
              }
            }}
          />
        ) : null}
        {trip.publishedAt && isOwner && !recap ? (
          <Button
            label="Share recap"
            onPress={() => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })}
          />
        ) : null}
        {trip.visibility === 'public' ? (
          <Button
            variant="secondary"
            label="Copy link"
            onPress={async () =>
              setShareStatus(await shareLink(tripLink(trip), `${trip.title} on TripFork`))
            }
          />
        ) : null}
      </View>
      {shareStatus ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
          {shareStatus}
        </ThemedText>
      ) : null}
      {inviteShown && isOwner ? (
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            try {
              const link = await store.resetInvite(trip.id);
              if (link) setShareStatus(`Old invite links no longer work. ${(await shareLink(link, `Plan ${trip.title} with me on TripFork`)) ?? 'New link shared'}.`);
            } catch (e) {
              setShareStatus(`Couldn’t reset the link: ${(e as Error).message}`);
            }
          }}>
          <ThemedText type="small" themeColor="tint" style={styles.gapTop}>
            Sent it to the wrong person? Reset invite link
          </ThemedText>
        </Pressable>
      ) : null}

      <SectionTitle>Travelers</SectionTitle>
      <View style={styles.pills}>
        {trip.members.map((m) => (
          <Pill
            key={m.userId}
            label={`${store.userName(m.userId)}${m.role === 'owner' ? ' · owner' : ''}`}
          />
        ))}
      </View>

      <TripNotes trip={trip} canEdit={canEdit} />
      {canEdit && trip.forkedFromId ? (
        <ForkNoteCard trip={trip} toName={trip.origin?.authorName ?? (source ? store.userName(source.authorId) : 'the original traveler')} />
      ) : null}

      <TripFitCard
        title={isMember ? 'Cost and pace' : 'Is this trip for me?'}
        fit={tripFit(trip, isMember ? 'member' : 'public', travelCosts(trip, isMember ? 'member' : 'public', tripLegs(trip, isMember ? store.currentUserId : undefined)))}
        onEditSuited={canEdit ? (list) => store.setSuitedFor(trip.id, list) : undefined}
        footer={isOwner ? <SharePaid trip={trip} /> : null}
      />

      <AnchorCard trip={trip} me={store.currentUserId} showWarnings={isMember} />

      <Itinerary trip={trip} interactive={isMember} canRate={canEdit} nav={nav} />

      {trip.votes.length > 0 ? <Votes trip={trip} interactive={isMember} /> : null}
      {isMember && trip.members.length > 1 ? <Costs trip={trip} /> : null}
      <ForkTree trip={trip} forks={store.forkCounts[trip.id] ?? 0} authorName={store.userName(trip.authorId)} />
      {trip.publishedAt && trip.visibility === 'public' ? (
        <TripQuestions tripId={trip.id} travelerName={store.userName(trip.authorId)} />
      ) : null}
      {trip.visibility === 'public' && !isMember ? <ReportTrip tripId={trip.id} /> : null}

      {/* Publishing is the last step, once the trip is done, so it sits at the end. */}
      {isOwner && !trip.publishedAt && !sample ? (
        <>
          <SectionTitle>Publish</SectionTitle>
          <PublishCard trip={trip} onPublish={publish} />
        </>
      ) : null}
      {isOwner && trip.publishedAt && !sample ? <BackToDrafts onConfirm={() => store.unpublish(trip.id)} /> : null}
    </Screen>
  );
}

function Itinerary({
  trip,
  interactive,
  canRate,
  nav,
}: {
  trip: Trip;
  interactive: boolean;
  canRate: boolean;
  nav: TripMapNav;
}) {
  const theme = useTheme();
  const store = useTrips();
  const me = store.currentUserId;
  const allStops = trip.days.flatMap((d) => d.stops);
  const weather = useDailyWeather(
    allStops.length ? centroid(allStops.map((s) => s.location)) : undefined,
    trip.days.map((d) => d.date),
  );
  const tips = weather ? weatherTips(trip.days, weather) : [];
  const view: PriceView = interactive ? 'member' : 'public';
  // Getting between stops, around the stops the viewer is skipping.
  const allLegs = tripLegs(trip, interactive ? me : undefined);
  const travel = travelCosts(trip, view, allLegs);
  const legs = pricedLegs(trip, view, allLegs);
  const dayName = (id: string) => {
    const i = trip.days.findIndex((d) => d.id === id);
    return `Day ${i + 1}`;
  };

  return (
    <>
      {/* One map for the whole trip. On a laptop it sits beside the page instead. */}
      {nav.wide ? null : (
        <>
          <SectionTitle>Map</SectionTitle>
          <TripOverviewMap trip={trip} nav={nav} me={interactive ? me : undefined} />
        </>
      )}

      {tips.length > 0 ? (
        <>
          <SectionTitle>Weather suggestions</SectionTitle>
          {tips.map((t) => (
            <Card key={`${t.kind}-${t.dayId}`} style={styles.stop}>
              <ThemedText type="smallBold">
                {t.kind === 'swap'
                  ? `Swap ${dayName(t.dayId)} and ${dayName(t.withDayId)}`
                  : `Rain backup for ${dayName(t.dayId)}`}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.reason}
                {weatherNote(weather?.find((w) => w.date === trip.days.find((d) => d.id === t.dayId)?.date)?.source)}
              </ThemedText>
              {t.kind === 'swap' && interactive ? (
                <TextAction
                  label="Swap these days"
                  onPress={() => store.swapDays(trip.id, t.dayId, t.withDayId)}
                />
              ) : null}
            </Card>
          ))}
        </>
      ) : null}

      {trip.days.map((day, i) => (
        <View key={day.id} ref={nav.dayNode(day.id)}>
          <SectionTitle action={<WeatherChip w={weather?.find((w) => w.date === day.date)} />}>
            Day {i + 1} · {day.title ?? day.date}
          </SectionTitle>
          <DayCostText total={dayCost(trip, i, view, [travel(i)])} />
          {day.from ? <PieceCreditLine from={day.from} what="Day from" /> : null}
          {!interactive && trip.publishedAt && day.stops.some(canTakeStop) ? <TakeLink trip={trip} dayId={day.id} /> : null}
          {nav.wide || !nav.onMap(day.id) ? null : (
            <View style={styles.mapLink}>
              <View style={[styles.dayDot, { backgroundColor: dayColor(i) }]} />
              <TextAction label="See on map" onPress={() => nav.showDay(day.id)} />
            </View>
          )}
          <DayNotes trip={trip} dayId={day.id} canEdit={canRate} />
          <DayTravelSummary travel={dayTravel(legs[i] ?? [], trip.members.length)} />
          <View style={styles.stops}>
            {day.stops.map((s, n) => {
              const leg = legs[i]?.find((l) => l.toId === s.id);
              return (
                <View key={s.id} style={styles.stopWithLeg}>
                  {leg ? (
                    <TravelLine
                      leg={leg}
                      onPick={canRate ? (mode) => store.setTravelMode(trip.id, s.id, mode) : undefined}
                    />
                  ) : null}
                  <View
                    ref={nav.stopNode(s.id)}
                    style={[styles.flashFrame, nav.flash === s.id && { borderColor: theme.tint }]}>
                    <StopRow trip={trip} stop={s} leg={leg} index={n + 1} interactive={interactive} canRate={canRate} dayCredited={s.from?.tripId === day.from?.tripId} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

function weatherNote(source?: DailyWeather['source']): string {
  if (source === 'typical') return ' Based on typical weather for these dates in past years.';
  if (source === 'estimate') return ' (Seasonal estimate.)';
  return '';
}

function WeatherChip({ w }: { w?: DailyWeather }) {
  if (!w) return null;
  const tone = w.rainChance >= 60 ? 'warning' : w.sky === 'clear' ? 'success' : 'neutral';
  return (
    <Pill
      tone={tone}
      label={`${skyLabel[w.sky]} · ${toF(w.highC)}°F · ${w.rainChance}% rain${w.source === 'estimate' ? ' (est.)' : w.source === 'typical' ? ' (typical)' : ''}`}
    />
  );
}

function StopRow({
  trip,
  stop,
  leg,
  index,
  interactive,
  canRate,
  dayCredited,
}: {
  trip: Trip;
  stop: Stop;
  /** The way into this stop; when the stop is itself the journey, its time and cost show here. */
  leg?: Leg;
  index: number;
  interactive: boolean;
  canRate: boolean;
  /** Its day already says which trip it came from. */
  dayCredited?: boolean;
}) {
  const store = useTrips();
  const auth = useAuth();
  const needAccount = useAccountGate();
  const theme = useTheme();
  const [rating, setRating] = useState(false);
  const [pricing, setPricing] = useState(false);
  // Photos of what was ordered: on food stops, for signed-in travelers.
  // Visitors are offered an account; builds without accounts don't offer it.
  const photoMode: PhotoMode =
    stop.kind !== 'food' ? 'off' : store.cloud && canUploadPhotos() ? 'upload' : auth.cloudAvailable ? 'signin' : 'off';
  const me = store.currentUserId;
  const skipping = stop.skippedBy.includes(me);
  const b = stop.booking;
  const bookUrl = safeUrl(b.url);
  const owner = b.ownerId ? store.userName(b.ownerId) : undefined;

  return (
    <Card style={[styles.stop, skipping && styles.dim]}>
      <View style={styles.stopHead}>
        <View style={[styles.index, { backgroundColor: theme.tintSoft }]}>
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            {index}
          </ThemedText>
        </View>
        <View style={styles.flex}>
          {stop.placeId ? (
            <ThemedText
              type="smallBold"
              style={{ color: theme.tint }}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/place/[id]', params: { id: stop.placeId! } })}>
              {stop.title} ›
            </ThemedText>
          ) : (
            <ThemedText type="smallBold">{stop.title}</ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            {[stop.startTime, stop.kind, ...stop.tags].filter(Boolean).join(' · ')}
          </ThemedText>
          {pricing ? null : (
            <StopMeta
              facts={stopFacts(trip, stop, interactive ? 'member' : 'public', leg)}
              paidBy={interactive ? undefined : store.userName(trip.authorId)}
            />
          )}
        </View>
      </View>

      {stop.notes ? <ThemedText type="small">{stop.notes}</ThemedText> : null}

      {pricing ? (
        <CostEditor
          value={stop.cost}
          duration={stop.durationMin}
          currency={tripCurrency(trip)}
          onCancel={() => setPricing(false)}
          onSave={(c, minutes) => {
            store.setStopCost(trip.id, stop.id, c);
            store.setStopDuration(trip.id, stop.id, minutes);
            setPricing(false);
          }}
        />
      ) : null}

      {rating ? (
        <ReviewEditor
          value={stop.review}
          photoMode={photoMode}
          onNeedAccount={() => needAccount('photos')}
          onCancel={() => setRating(false)}
          onSave={(r) => {
            store.setReview(trip.id, stop.id, r);
            setRating(false);
          }}
        />
      ) : (
        <TravelerReview review={stop.review} by={store.userName(trip.authorId)} stopTitle={stop.title} />
      )}
      {stop.from || trip.origin ? (
        <TravelerReview review={stop.originReview} by={stop.from?.authorName ?? trip.origin!.authorName} stopTitle={stop.title} origin />
      ) : null}
      {stop.from && !dayCredited ? <PieceCreditLine from={stop.from} /> : null}
      {!interactive && trip.publishedAt && canTakeStop(stop) ? <TakeLink trip={trip} stopId={stop.id} /> : null}

      <View style={styles.pills}>
        <OutcomePill stop={stop} />
        {stop.suggested ? <Pill tone="neutral" label="✨ Suggested by TripFork" /> : null}
        {b.status === 'to_book' ? (
          <Pill tone="warning" label={owner ? `${owner} to book` : 'Needs booking'} />
        ) : null}
        {b.status === 'booked' ? (
          <Pill
            tone="success"
            label={`Booked${b.confirmationCode ? ` · ${b.confirmationCode}` : ''}${
              b.priceCents ? ` · ${formatMoney(b.priceCents, b.currency)}` : ''
            }`}
          />
        ) : null}
        {stop.anchorId ? <Pill tone="tint" label="🔒 Fixed event" /> : null}
        {stop.skippedBy.length > 0 ? (
          <Pill label={`Skipping: ${stop.skippedBy.map(store.userName).join(', ')}`} />
        ) : null}
      </View>

      {interactive ? (
        <View style={styles.rowActions}>
          {bookUrl && b.status !== 'booked' ? (
            <TextAction label={`Book on ${linkHost(bookUrl)}`} onPress={() => WebBrowser.openBrowserAsync(bookUrl)} />
          ) : null}
          {b.status === 'to_book' ? (
            <TextAction
              label="Mark booked"
              onPress={() =>
                store.updateBooking(trip.id, stop.id, { status: 'booked', paidById: me })
              }
            />
          ) : null}
          <TextAction
            label={skipping ? "I'm going" : "I'll skip this"}
            onPress={() => store.toggleSkip(trip.id, stop.id)}
          />
          {canRate && !pricing ? (
            <TextAction label={stop.cost || stop.durationMin ? 'Edit time & cost' : 'Add time & cost'} onPress={() => setPricing(true)} />
          ) : null}
          {canRate && !rating ? (
            <TextAction
              label={stop.review ? 'Edit rating' : photoMode !== 'off' ? 'Rate & add photos' : 'Rate'}
              onPress={() => setRating(true)}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/** The author's choice to show what each traveler paid on the public page. Off by default. */
function SharePaid({ trip }: { trip: Trip }) {
  const store = useTrips();
  const anyPaid = trip.days.some((d) => d.stops.some((s) => s.booking.status === 'booked' && s.booking.priceCents));
  if (!anyPaid) return null;
  return (
    <View style={styles.stop}>
      <ThemedText type="small" themeColor="textSecondary">
        {trip.sharePaid
          ? 'What each of you paid shows on the public page, so people who fork know the real cost. Booking codes stay private.'
          : 'What you paid is private. People outside the trip see only estimates.'}
      </ThemedText>
      <TextAction
        label={trip.sharePaid ? 'Hide what we paid' : 'Show what we paid on the public page'}
        onPress={() => store.setSharePaid(trip.id, !trip.sharePaid)}
      />
    </View>
  );
}

/** The travelers' note about the whole trip, and on a fork, the original traveler's. */
function TripNotes({ trip, canEdit }: { trip: Trip; canEdit: boolean }) {
  const store = useTrips();
  const [editing, setEditing] = useState(false);
  if (!trip.blurb && !trip.origin?.blurb && !canEdit) return null;
  return (
    <Card style={[styles.stop, styles.gapTop]}>
      {trip.origin?.blurb ? <Blurb text={trip.origin.blurb} by={trip.origin.authorName} origin /> : null}
      {editing ? (
        <BlurbEditor
          value={trip.blurb}
          max={TRIP_BLURB_MAX}
          placeholder="What should people know before they fork this trip? Pace, budget, what you'd change."
          onCancel={() => setEditing(false)}
          onSave={(text) => {
            store.setTripBlurb(trip.id, text);
            setEditing(false);
          }}
        />
      ) : (
        <Blurb text={trip.blurb} by={store.userName(trip.authorId)} />
      )}
      {canEdit && !editing ? (
        <TextAction label={trip.blurb ? 'Edit trip note' : '+ Add a note about this trip for people who fork it'} onPress={() => setEditing(true)} />
      ) : null}
    </Card>
  );
}

/** A day's blurb, and on a fork, the original traveler's. */
function DayNotes({ trip, dayId, canEdit }: { trip: Trip; dayId: string; canEdit: boolean }) {
  const store = useTrips();
  const [editing, setEditing] = useState(false);
  const day = trip.days.find((d) => d.id === dayId);
  if (!day) return null;
  if (!day.blurb && !day.originBlurb && !canEdit) return null;
  return (
    <View style={[styles.stop, styles.dayNotes]}>
      {day.originBlurb && (day.from || trip.origin) ? <Blurb text={day.originBlurb} by={day.from?.authorName ?? trip.origin!.authorName} origin /> : null}
      {editing ? (
        <BlurbEditor
          value={day.blurb}
          max={REVIEW_NOTE_MAX}
          placeholder="Context for this day, like how tiring it is or what to book ahead."
          onCancel={() => setEditing(false)}
          onSave={(text) => {
            store.setDayBlurb(trip.id, dayId, text);
            setEditing(false);
          }}
        />
      ) : (
        <Blurb text={day.blurb} by={store.userName(trip.authorId)} />
      )}
      {canEdit && !editing ? <TextAction label={day.blurb ? 'Edit day note' : '+ Note about this day'} onPress={() => setEditing(true)} /> : null}
    </View>
  );
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <ThemedText type="smallBold" style={{ color: theme.tint }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function Votes({ trip, interactive }: { trip: Trip; interactive: boolean }) {
  const store = useTrips();
  const theme = useTheme();
  return (
    <>
      <SectionTitle>Group votes</SectionTitle>
      {trip.votes.map((v) => (
        <Card key={v.id} style={styles.stop}>
          <ThemedText type="smallBold">{v.question}</ThemedText>
          {v.options.map((o) => {
            const mine = o.voterIds.includes(store.currentUserId);
            return (
              <Pressable
                key={o.id}
                disabled={!interactive || v.closed}
                onPress={() => store.castVote(trip.id, v.id, o.id)}
                style={[styles.option, { borderColor: mine ? theme.tint : theme.border }]}>
                <ThemedText type="small" style={styles.flex}>
                  {o.label}
                </ThemedText>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  {o.voterIds.length}
                </ThemedText>
              </Pressable>
            );
          })}
        </Card>
      ))}
    </>
  );
}

function Costs({ trip }: { trip: Trip }) {
  const store = useTrips();
  const memberIds = trip.members.map((m) => m.userId);
  const all = [...trip.expenses, ...expensesFromBookings(trip)];
  const total = all.reduce((s, e) => s + e.amountCents, 0);
  const transfers = settleUp(balances(memberIds, all));

  return (
    <>
      <SectionTitle>Costs</SectionTitle>
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          {formatMoney(total)} across {all.length} expenses. People who skipped a stop don't pay
          for it.
        </ThemedText>
        {transfers.length === 0 ? (
          <ThemedText type="small">Everyone is settled up.</ThemedText>
        ) : (
          transfers.map((t) => (
            <ThemedText key={`${t.fromId}-${t.toId}`} type="small">
              {store.userName(t.fromId)} owes {store.userName(t.toId)}{' '}
              <ThemedText type="smallBold">{formatMoney(t.amountCents)}</ThemedText>
            </ThemedText>
          ))
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  gapTop: { marginTop: Spacing.two },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  stops: { gap: Spacing.two, marginTop: Spacing.two },
  stop: { gap: Spacing.two },
  stopWithLeg: { gap: Spacing.two },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.one },
  dayDot: { width: 10, height: 10, borderRadius: 5 },
  // Outlines a stop for a moment after its pin is tapped.
  flashFrame: { borderWidth: 2, borderColor: 'transparent', borderRadius: Radius.lg + 2, margin: -2 },
  dim: { opacity: 0.55 },
  dayNotes: { marginBottom: Spacing.two },
  stopHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  index: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
