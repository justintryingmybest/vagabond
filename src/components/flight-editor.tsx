/** Form for the traveler's own flight on the fork screen. Everything typed here is untrusted text. */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { findAirport, normalizeCode, type MyFlight } from '@/lib/flights';

export type DayChoice = { id: string; label: string };

export function FlightEditor({
  value,
  onChange,
  dayId,
  onDay,
  days,
}: {
  value: MyFlight;
  onChange: (next: MyFlight) => void;
  dayId: string;
  onDay: (dayId: string) => void;
  days: DayChoice[];
}) {
  const theme = useTheme();
  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];
  const set = (patch: Partial<MyFlight>) => onChange({ ...value, ...patch });
  const from = findAirport(value.from);
  const to = findAirport(value.to);
  const route =
    normalizeCode(value.from).length === 3 && normalizeCode(value.to).length === 3
      ? `${from?.city ?? normalizeCode(value.from)} to ${to?.city ?? normalizeCode(value.to)}`
      : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Field label="From">
          <TextInput
            value={value.from}
            onChangeText={(t) => set({ from: normalizeCode(t) })}
            placeholder="ORD"
            autoCapitalize="characters"
            maxLength={3}
            style={input}
            accessibilityLabel="From airport code"
          />
        </Field>
        <Field label="To">
          <TextInput
            value={value.to}
            onChangeText={(t) => set({ to: normalizeCode(t) })}
            placeholder="SPU"
            autoCapitalize="characters"
            maxLength={3}
            style={input}
            accessibilityLabel="To airport code"
          />
        </Field>
      </View>
      {route ? (
        <ThemedText type="small" themeColor="textSecondary">
          {route}
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        <Field label="Departs">
          <TextInput
            value={value.departTime ?? ''}
            onChangeText={(t) => set({ departTime: t })}
            placeholder="17:30"
            maxLength={5}
            style={input}
            accessibilityLabel="Departure time"
          />
        </Field>
        <Field label="Lands">
          <TextInput
            value={value.arriveTime ?? ''}
            onChangeText={(t) => set({ arriveTime: t })}
            placeholder="10:40"
            maxLength={5}
            style={input}
            accessibilityLabel="Arrival time"
          />
        </Field>
        <Field label="Flight no.">
          <TextInput
            value={value.flightNumber ?? ''}
            onChangeText={(t) => set({ flightNumber: t })}
            placeholder="UA 123"
            autoCapitalize="characters"
            maxLength={10}
            style={input}
            accessibilityLabel="Flight number"
          />
        </Field>
      </View>

      <ThemedText type="smallBold">Day it departs</ThemedText>
      <View style={styles.chips}>
        {days.map((d) => {
          const on = d.id === dayId;
          return (
            <Pressable
              key={d.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onDay(d.id)}
              style={[styles.chip, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : 'transparent' }]}>
              <ThemedText type="small" style={on ? { color: theme.tint } : undefined}>
                {d.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      <Field label="Booking link (optional)">
        <TextInput
          value={value.url ?? ''}
          onChangeText={(t) => set({ url: t })}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={500}
          style={input}
          accessibilityLabel="Booking link"
        />
      </Field>
      <Field label="Confirmation code, if booked (optional)">
        <TextInput
          value={value.confirmationCode ?? ''}
          onChangeText={(t) => set({ confirmationCode: t })}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={20}
          style={input}
          accessibilityLabel="Confirmation code"
        />
      </Field>
      <ThemedText type="small" themeColor="textSecondary">
        Only people on your trip see the confirmation code. It never shows on a published trip.
      </ThemedText>
    </View>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two, marginTop: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.two },
  field: { flex: 1, gap: Spacing.one },
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one, minHeight: 32, justifyContent: 'center' },
});
