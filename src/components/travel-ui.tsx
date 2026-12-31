/**
 * The slim line between two stops: how to get there, about how long, a rough
 * cost, what it takes, and a warning when the plan is too tight. Tap it for
 * other ways to go and directions in a maps app.
 */
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { safeUrl } from '@/lib/safe-url';
import {
  clock12,
  formatCostEstimate,
  formatMinutes,
  MODE_ICON,
  MODE_LABEL,
  modeLabel,
  toMin,
  type DayTravel,
  type Leg,
} from '@/lib/travel';
import type { TravelMode } from '@/lib/types';

function summary(leg: Leg): string {
  if (leg.covered) return `${MODE_ICON.other} Getting there is part of the guided trip`;
  const parts = [`${MODE_ICON[leg.mode]} ${modeLabel(leg)}`];
  if (leg.minutes) parts.push(`${leg.minutesFrom === 'traveler' ? '' : 'about '}${formatMinutes(leg.minutes)}`);
  if (leg.cost) parts.push(formatCostEstimate(leg.cost));
  const leave = toMin(leg.leaveBy);
  if (leave !== undefined && leg.type === 'move') parts.push(`leave by ${clock12(leave)}`);
  return parts.join(' · ');
}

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
  const canOpen = !leg.covered && (!!directions || (!!onPick && leg.options.length > 1));
  const extra = [
    leg.fromLodging ? 'From where you’re staying' : '',
    leg.alt ? `or ${MODE_LABEL[leg.alt.mode].toLowerCase()} about ${formatMinutes(leg.alt.minutes)}${leg.alt.cost ? `, ${formatCostEstimate(leg.alt.cost)}` : ''}` : '',
    ...leg.needs,
  ].filter(Boolean);

  return (
    <View style={styles.wrap}>
      <View style={[styles.rail, { borderColor: leg.warning ? theme.warning : theme.border }]} />
      <View style={styles.body}>
        <Pressable
          accessibilityRole={canOpen ? 'button' : undefined}
          accessibilityLabel={`${summary(leg)}. ${canOpen ? (open ? 'Hide options' : 'Show options and directions') : ''}`}
          disabled={!canOpen}
          onPress={() => setOpen((o) => !o)}
          hitSlop={6}>
          <ThemedText type="small" themeColor="textSecondary">
            {summary(leg)}
            {canOpen ? <ThemedText type="small" style={{ color: theme.tint }}>{open ? '  ▴' : '  ▾'}</ThemedText> : null}
          </ThemedText>
        </Pressable>
        {extra.length ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.extra}>
            {extra.join(' · ')}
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
  const parts = [`Getting around: about ${formatMinutes(Math.round(travel.minutes / 5) * 5 || travel.minutes)}`];
  if (travel.cost) parts.push(`${formatCostEstimate(travel.cost)} (estimate)`);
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
