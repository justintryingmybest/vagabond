/**
 * The slim line between two stops. It holds only travel: how, about how
 * long, and a rough cost when there is one. Must-knows (a tight connection,
 * when to be at the airport or port) stay visible; everything else (leave-by,
 * other ways to go, what to book, directions) is behind a tap.
 *
 * When the next stop is itself the journey (a ferry, a drive to the next
 * town), its time and cost show on that stop instead (StopMeta), and this
 * line only carries its must-knows.
 */
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatCost } from '@/lib/prices';
import { safeUrl } from '@/lib/safe-url';
import {
  clock12,
  formatMinutes,
  MODE_ICON,
  MODE_LABEL,
  modeLabel,
  toMin,
  type DayTravel,
  type Leg,
} from '@/lib/travel';
import type { TravelMode } from '@/lib/types';

/** A leg's rough cost: per person, or for the whole group (a taxi, fuel). */
function legCost(c: NonNullable<Leg['cost']>): string {
  const amount = formatCost(c);
  return amount === 'Free' ? amount : `≈ ${amount}${c.per === 'person' ? ' each' : ' total'}`;
}

function summary(leg: Leg): string {
  if (leg.covered) return `${MODE_ICON.other} Getting there is part of the guided trip`;
  const parts = [`${MODE_ICON[leg.mode]} ${modeLabel(leg)}`];
  if (leg.minutes) parts.push(`${leg.minutesFrom === 'traveler' ? '' : 'about '}${formatMinutes(leg.minutes)}`);
  if (leg.cost) parts.push(legCost(leg.cost));
  return parts.join(' · ');
}

/** Needs that can't wait for a tap: when to be at the airport or port, a last-transit warning. */
const mustKnow = (n: string) => /^(Be at|Late:)/.test(n);

export function TravelLine({
  leg,
  onPick,
}: {
  leg: Leg;
  /** Set when the viewer can change how the group gets there. */
  onPick?: (mode: TravelMode | undefined) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const directions = safeUrl(leg.directions);
  const journey = leg.type === 'journey';
  const leave = toMin(leg.leaveBy);
  const visible = leg.needs.filter(mustKnow);
  const hidden = [
    leg.fromLodging ? 'From where you’re staying' : '',
    leave !== undefined && !journey ? `Leave by ${clock12(leave)}` : '',
    leg.alt ? `Or ${MODE_LABEL[leg.alt.mode].toLowerCase()}, about ${formatMinutes(leg.alt.minutes)}${leg.alt.cost ? `, ${legCost(leg.alt.cost)}` : ''}` : '',
    ...leg.needs.filter((n) => !mustKnow(n)),
  ].filter(Boolean);
  const canOpen = !leg.covered && (!!directions || hidden.length > 0 || (!!onPick && leg.options.length > 1));
  // A journey's own time and cost are on its stop: here only what must be known before it.
  const headline = journey ? visible.shift() : summary(leg);
  if (journey && !headline && !leg.warning && !leg.farWarning) return null;

  return (
    <View style={styles.wrap}>
      <View style={[styles.rail, { borderColor: leg.warning ? theme.warning : theme.border }]} />
      <View style={styles.body}>
        <Pressable
          accessibilityRole={canOpen ? 'button' : undefined}
          accessibilityLabel={`${headline ?? summary(leg)}. ${canOpen ? (open ? 'Hide details' : 'Show details and directions') : ''}`}
          disabled={!canOpen}
          onPress={() => setOpen((o) => !o)}
          hitSlop={6}>
          <ThemedText type="small" themeColor="textSecondary">
            {journey ? `${MODE_ICON[leg.mode]} ${headline ?? 'Details'}` : headline}
            {canOpen ? <ThemedText type="small" style={{ color: theme.tint }}>{open ? '  ▴' : '  ▾'}</ThemedText> : null}
          </ThemedText>
        </Pressable>
        {visible.length ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.extra}>
            {visible.join(' · ')}
          </ThemedText>
        ) : null}
        {leg.warning ? (
          <ThemedText type="small" style={{ color: theme.warning }}>
            ⚠️ {leg.warning}
          </ThemedText>
        ) : null}
        {leg.farWarning ? (
          <ThemedText type="small" style={{ color: theme.warning }}>
            ⚠️ {leg.farWarning}
          </ThemedText>
        ) : null}

        {open ? (
          <View style={styles.panel}>
            {hidden.length ? (
              <ThemedText type="small" themeColor="textSecondary">
                {hidden.join(' · ')}
              </ThemedText>
            ) : null}
            {onPick && leg.type === 'move' && leg.options.length > 1 ? (
              <View style={styles.modes}>
                {leg.options.map((m) => {
                  const on = m === leg.mode;
                  return (
                    <Pressable
                      key={m}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => onPick(on && leg.picked ? undefined : m)}
                      style={[
                        styles.mode,
                        { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : 'transparent' },
                      ]}>
                      <ThemedText type="small" style={{ color: on ? theme.tint : theme.text }}>
                        {MODE_ICON[m]} {MODE_LABEL[m]}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {directions ? (
              <Pressable accessibilityRole="link" onPress={() => Linking.openURL(directions)} hitSlop={6}>
                <ThemedText type="smallBold" style={{ color: theme.tint }}>
                  Directions in Google Maps ↗
                </ThemedText>
              </Pressable>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
              {leg.minutesFrom === 'traveler'
                ? 'Time from the traveler’s notes. '
                : 'Times and costs are estimates from distance. '}
              Check the maps app for real routes, times and fares.
              {leg.picked ? '' : onPick && leg.type === 'move' ? ' TripFork picked this way to go; tap another to change it.' : ''}
            </ThemedText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** One line under a day's map: total time getting around and rough cost. */
export function DayTravelSummary({ travel }: { travel: DayTravel }) {
  const theme = useTheme();
  const moving = travel.legs.filter((l) => !l.covered && l.minutes);
  if (!moving.length) return null;
  // Cost is in the day's total above; this line is only about time.
  const parts = [`Getting around: about ${formatMinutes(Math.round(travel.minutes / 5) * 5 || travel.minutes)}`];
  return (
    <View style={styles.daySummary}>
      <ThemedText type="small" themeColor="textSecondary">
        {parts.join(' · ')}
      </ThemedText>
      {travel.tight ? (
        <ThemedText type="small" style={{ color: theme.warning }}>
          ⚠️ {travel.tight === 1 ? '1 tight connection' : `${travel.tight} tight connections`} today
        </ThemedText>
      ) : null}
      {travel.warning ? (
        <ThemedText type="small" style={{ color: theme.warning }}>
          ⚠️ {travel.warning}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: Spacing.three, paddingLeft: Spacing.three + 14, paddingVertical: 2 },
  rail: { width: 0, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: 2 },
  body: { flex: 1, gap: 2 },
  extra: { opacity: 0.85 },
  panel: { gap: Spacing.two, marginTop: Spacing.one, marginBottom: Spacing.one },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  mode: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.two + 2, paddingVertical: 4 },
  fine: { fontSize: 12 },
  daySummary: { marginTop: Spacing.two, gap: 2 },
});
