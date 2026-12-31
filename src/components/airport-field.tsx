/** Type a city or airport code, then tap the matching airport. */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type Airport, searchAirports } from '@/lib/flights';

export const airportName = (a: Airport) => `${a.city} (${a.code})`;

export function AirportField({
  label,
  value,
  onChange,
  placeholder = 'City or airport, e.g. New York or JFK',
}: {
  label: string;
  value: Airport | null;
  onChange: (a: Airport | null) => void;
  placeholder?: string;
}) {
  const theme = useTheme();
  const [text, setText] = useState(value ? airportName(value) : '');
  const [focused, setFocused] = useState(false);
  const matches = focused && (!value || text !== airportName(value)) ? searchAirports(text) : [];

  return (
    <View style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        value={text}
        onChangeText={(t) => {
          setText(t);
          if (value) onChange(null);
        }}
        onFocus={() => setFocused(true)}
        // Leave time for a tap on a match to land before the list goes away.
        onBlur={() => setTimeout(() => setFocused(false), 200)}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        maxLength={60}
        autoCorrect={false}
        accessibilityLabel={label}
        style={[styles.input, { color: theme.text, borderColor: value ? theme.tint : theme.border }]}
      />
      {matches.length ? (
        <View style={[styles.list, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          {matches.map((a) => (
            <Pressable
              key={a.code}
              accessibilityRole="button"
              accessibilityLabel={airportName(a)}
              onPress={() => {
                onChange(a);
                setText(airportName(a));
                setFocused(false);
              }}
              style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.tintSoft : 'transparent' }]}>
              <ThemedText type="small">✈️ {a.city}</ThemedText>
              <ThemedText type="smallBold" themeColor="textSecondary">
                {a.code}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
      {focused && !value && text.trim().length >= 2 && !matches.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          No airport found. Try the nearest big city or its 3-letter code.
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.one },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: 'PlusJakartaSans_500Medium',
  },
  list: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
