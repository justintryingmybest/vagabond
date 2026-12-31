/**
 * Pieces of the Today view (src/app/today/[id].tsx) that other screens use
 * too: the did it / skipped / swapped buttons, the pill that shows a stop's
 * outcome, and the booking "ticket" with its confirmation code.
 */
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Pill } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { outcomeLabel, SWAP_TITLE_MAX } from '@/lib/outcome';
import { linkHost, safeUrl } from '@/lib/safe-url';
import type { LatLng, OutcomeStatus, Stop, StopOutcome } from '@/lib/types';

/** A stop's outcome as a small pill, or nothing when it isn't marked. */
export function OutcomePill({ stop }: { stop: Stop }) {
  const o = stop.outcome;
  if (!o) return null;
  return <Pill tone={o.status === 'done' ? 'success' : o.status === 'skipped' ? 'neutral' : 'tint'} label={outcomeLabel(o)} />;
}

const CHOICES: { status: OutcomeStatus; label: string }[] = [
  { status: 'done', label: '✓ Did it' },
  { status: 'skipped', label: 'Skipped' },
  { status: 'swapped', label: '⇄ Swapped' },
];

/** Did it / Skipped it / Swapped it. Tapping the current choice again clears it. */
export function OutcomeButtons({
  stop,
  onMark,
  compact,
}: {
  stop: Stop;
  onMark: (o: StopOutcome | undefined) => void;
  compact?: boolean;
}) {
  const theme = useTheme();
  const [swapping, setSwapping] = useState(false);
  const [title, setTitle] = useState(stop.outcome?.instead?.title ?? '');
  const [here, setHere] = useState<LatLng | undefined>(stop.outcome?.instead?.location);
  const [locating, setLocating] = useState<string | null>(null);
  const current = stop.outcome?.status;
  const geo = Platform.OS === 'web' ? (globalThis.navigator as Navigator | undefined)?.geolocation : undefined;

  if (swapping) {
    const save = () => {
      const t = title.trim();
      if (!t) return;
      onMark({ status: 'swapped', instead: { title: t, ...(here ? { location: here } : {}) } });
      setSwapping(false);
    };
    const pinHere = () => {
      if (!geo) return;
      setLocating('Finding you…');
      geo.getCurrentPosition(
        (p) => {
          // About 100 m: enough for the recap map, not your exact spot.
          setHere({ lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 });
          setLocating(null);
        },
        () => setLocating('Couldn’t get your location. It’ll go where the planned stop was.'),
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
      );
    };
    return (
      <View style={styles.swap}>
        <ThemedText type="smallBold">What did you do instead?</ThemedText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={SWAP_TITLE_MAX}
          autoFocus
          placeholder="e.g. Lunch at the fish market"
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="What you did instead"
          onSubmitEditing={save}
          style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {here
            ? 'Pinned about where you are now (to within ~100 m).'
            : 'Goes on the map where the planned stop was.'}{' '}
          Public if you publish the trip, and people who fork it get this instead.
        </ThemedText>
        {locating ? (
          <ThemedText type="small" themeColor="textSecondary">
            {locating}
          </ThemedText>
        ) : null}
        <View style={styles.row}>
          <Chip label="Save" on onPress={save} disabled={!title.trim()} />
          {geo ? <Chip label={here ? '📍 Pinned here' : '📍 Pin where I am'} onPress={here ? () => setHere(undefined) : pinHere} /> : null}
          <Chip label="Cancel" onPress={() => setSwapping(false)} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={`What happened at ${stop.title}`}>
      {CHOICES.map((c) => (
        <Chip
          key={c.status}
          label={c.label}
          on={current === c.status}
          small={compact}
          onPress={() => {
            if (current === c.status) onMark(undefined);
            else if (c.status === 'swapped') setSwapping(true);
            else onMark({ status: c.status });
          }}
        />
      ))}
    </View>
  );
}

function Chip({
  label,
  on,
  onPress,
  disabled,
  small,
}: {
  label: string;
  on?: boolean;
  onPress: () => void;
  disabled?: boolean;
  small?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: !!on, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        small && styles.chipSmall,
        {
          borderColor: on ? theme.tint : theme.border,
          backgroundColor: on ? theme.tintSoft : theme.background,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}>
      <ThemedText type="smallBold" style={{ color: on ? theme.tint : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/**
 * The booking for a stop, like a ticket: who it's with, the confirmation
 * code in large type, and the booking link. Only ever shown to the trip's
 * own travelers (codes never leave the members' copy).
 */
export function BookingTicket({ stop }: { stop: Stop }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const b = stop.booking;
  const link = safeUrl(b.url);
  if (b.status === 'not_needed' && !link) return null;
  const copy = async () => {
    const nav = globalThis.navigator as Navigator | undefined;
    if (Platform.OS === 'web' && nav?.clipboard && b.confirmationCode) {
      try {
        await nav.clipboard.writeText(b.confirmationCode);
        setCopied(true);
      } catch {
        // the code is on screen to read anyway
      }
    }
  };
  return (
    <View style={[styles.ticket, { borderColor: theme.border, backgroundColor: theme.background }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {b.status === 'booked' ? `🎟️ Booked${b.provider ? ` with ${b.provider}` : ''}` : b.status === 'to_book' ? '⚠️ Not booked yet' : (b.provider ?? 'Booking')}
      </ThemedText>
      {b.confirmationCode ? (
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={`Confirmation code ${b.confirmationCode}. Tap to copy.`}>
          <ThemedText selectable style={styles.code}>
            {b.confirmationCode}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {copied ? 'Copied' : Platform.OS === 'web' ? 'Confirmation code · tap to copy' : 'Confirmation code'}
          </ThemedText>
        </Pressable>
      ) : b.status === 'booked' ? (
        <ThemedText type="small" themeColor="textSecondary">
          No confirmation code saved.
        </ThemedText>
      ) : null}
      {link ? (
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(link)} hitSlop={6}>
          <ThemedText type="smallBold" themeColor="tint">
            {b.status === 'booked' ? `Open booking on ${linkHost(link)} ›` : `Book on ${linkHost(link)} ›`}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  chipSmall: { paddingHorizontal: 10, paddingVertical: 6 },
  swap: { gap: Spacing.two },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  ticket: { borderWidth: 1, borderStyle: 'dashed', borderRadius: Radius.md, padding: Spacing.three, gap: 4 },
  code: { fontSize: 26, fontWeight: '800', letterSpacing: 2 },
});
