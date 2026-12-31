/**
 * Calendar date pickers, drawn in plain React Native so they look the same
 * on iOS and the web.
 *
 * - `DateRangeField`: tap the first and last day of a trip.
 * - `DateField`: tap one day, e.g. an event's date.
 *
 * Both show a one-line summary and open an inline month calendar when tapped.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  addMonths,
  type DateRange,
  longDate,
  MAX_TRIP_DAYS,
  monthGrid,
  monthOf,
  monthTitle,
  rangeDays,
  rangeLabel,
  shortDate,
  tapRange,
} from '@/lib/calendar';
import { addDays } from '@/lib/dates';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Pick a trip's first and last day. `end` is the last day, inclusive. */
export function DateRangeField({
  start,
  end,
  onChange,
  maxDays = MAX_TRIP_DAYS,
  label = 'Dates',
}: {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  maxDays?: number;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  // While picking, the range may have only a first day.
  const [picking, setPicking] = useState<DateRange | null>(null);
  const shown: DateRange = picking ?? { start, end };
  const days = rangeDays({ start, end });

  function tap(date: string) {
    const next = tapRange(picking, date, maxDays);
    if (next.end) {
      onChange(next.start, next.end);
      setPicking(null);
      setOpen(false);
    } else {
      setPicking(next);
    }
  }

  return (
    <View>
      <Summary
        label={label}
        value={rangeLabel(start, end)}
        detail={`${days} ${days === 1 ? 'day' : 'days'}`}
        open={open}
        onPress={() => {
          setOpen((o) => !o);
          setPicking(null);
        }}
      />
      {open ? (
        <>
          <ThemedText type="small" themeColor="textSecondary" style={styles.prompt}>
            {picking ? 'Now tap your last day.' : 'Tap your first day.'}
          </ThemedText>
          <MonthCalendar
            initialMonth={monthOf(start)}
            range={shown}
            onTap={tap}
            isDisabled={(d) =>
              d < todayIso() || (!!picking && !picking.end && d > addDays(picking.start, maxDays - 1))
            }
          />
        </>
      ) : null}
    </View>
  );
}

/** Pick one day. */
export function DateField({
  value,
  onChange,
  label = 'Date',
  allowPast = false,
}: {
  value: string;
  onChange: (date: string) => void;
  label?: string;
  /** Let past days be picked, e.g. for a trip that already happened. */
  allowPast?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Summary label={label} value={shortDate(value)} open={open} onPress={() => setOpen((o) => !o)} />
      {open ? (
        <MonthCalendar
          initialMonth={monthOf(value)}
          range={{ start: value, end: value }}
          onTap={(d) => {
            onChange(d);
            setOpen(false);
          }}
          isDisabled={(d) => !allowPast && d < todayIso()}
        />
      ) : null}
    </View>
  );
}

function Summary({
  label,
  value,
  detail,
  open,
  onPress,
}: {
  label: string;
  value: string;
  detail?: string;
  open: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${label}: ${value}${detail ? `, ${detail}` : ''}. ${open ? 'Close calendar' : 'Change'}`}
      onPress={onPress}
      style={({ pressed }) => [styles.summary, { borderColor: open ? theme.tint : theme.border, opacity: pressed ? 0.8 : 1 }]}>
      <View style={styles.summaryText}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
        <ThemedText type="smallBold">
          📅 {value}
          {detail ? <ThemedText type="small" themeColor="textSecondary">{`  ·  ${detail}`}</ThemedText> : null}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" style={{ color: theme.tint }}>
        {open ? 'Done' : 'Change'}
      </ThemedText>
    </Pressable>
  );
}

function MonthCalendar({
  initialMonth,
  range,
  onTap,
  isDisabled,
}: {
  initialMonth: string;
  range: DateRange;
  onTap: (date: string) => void;
  isDisabled: (date: string) => boolean;
}) {
  const theme = useTheme();
  const thisMonth = monthOf(todayIso());
  // A past date (e.g. the original trip's) opens on this month, since past days can't be picked.
  const [month, setMonth] = useState(initialMonth < thisMonth ? thisMonth : initialMonth);
  const end = range.end ?? range.start;

  return (
    <View style={styles.calendar}>
      <View style={styles.header}>
        <NavButton
          label="‹"
          name="Previous month"
          disabled={month <= thisMonth}
          onPress={() => setMonth((m) => addMonths(m, -1))}
        />
        <ThemedText type="smallBold">{monthTitle(month)}</ThemedText>
        <NavButton label="›" name="Next month" onPress={() => setMonth((m) => addMonths(m, 1))} />
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((w, i) => (
          <ThemedText key={i} type="small" themeColor="textSecondary" style={styles.weekday}>
            {w}
          </ThemedText>
        ))}
      </View>
      {monthGrid(month).map((week, wi) => (
        <View key={wi} style={styles.week}>
          {week.map((d, di) => {
            if (!d) return <View key={di} style={styles.cell} />;
            const disabled = isDisabled(d);
            const edge = d === range.start || d === end;
            const inside = d > range.start && d < end;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={longDate(d)}
                accessibilityState={{ selected: edge || inside, disabled }}
                disabled={disabled}
                onPress={() => onTap(d)}
                style={styles.cell}>
                {inside || (edge && range.start !== end) ? (
                  <View
                    style={[
                      styles.band,
                      { backgroundColor: theme.tintSoft },
                      d === range.start && styles.bandStart,
                      d === end && styles.bandEnd,
                    ]}
                  />
                ) : null}
                <View style={[styles.dot, edge && { backgroundColor: theme.tint }]}>
                  <ThemedText
                    type={edge ? 'smallBold' : 'small'}
                    style={{ color: edge ? '#fff' : disabled ? theme.border : theme.text }}>
                    {Number(d.slice(8))}
                  </ThemedText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function NavButton({
  label,
  name,
  onPress,
  disabled,
}: {
  label: string;
  name: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.nav, { borderColor: theme.border, opacity: disabled ? 0.35 : 1 }]}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

const CELL = 40;

const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  summaryText: { flex: 1, gap: 2 },
  prompt: { marginTop: Spacing.two },
  calendar: { marginTop: Spacing.two, alignSelf: 'center', width: CELL * 7 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.one },
  nav: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekday: { width: CELL, textAlign: 'center' },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', top: 4, bottom: 4, left: 0, right: 0 },
  bandStart: { left: CELL / 2 },
  bandEnd: { right: CELL / 2 },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
