/** Building blocks for place suggestions: photos, rows, tour cards, stars. */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PlaceCategory, PlacePhoto, PlaceResult } from '@/integrations';
import { formatMoney } from '@/lib/costs';

export const CATEGORY: Record<PlaceCategory, { label: string; emoji: string; colors: [string, string] }> = {
  restaurant: { label: 'Restaurant', emoji: '🍽️', colors: ['#FF9A62', '#F0386B'] },
  cafe: { label: 'Café', emoji: '☕', colors: ['#E8B07A', '#B9734A'] },
  market: { label: 'Market', emoji: '🧺', colors: ['#FFC15E', '#FF7A45'] },
  bar: { label: 'Bar', emoji: '🍸', colors: ['#7C4DFF', '#F0386B'] },
  sight: { label: 'Sight', emoji: '🏛️', colors: ['#5B8DEF', '#2BB8A3'] },
  museum: { label: 'Museum', emoji: '🖼️', colors: ['#6C63FF', '#3D3D9E'] },
  park: { label: 'Park', emoji: '🌳', colors: ['#2BB8A3', '#1F7A4D'] },
  tour: { label: 'Tour', emoji: '🎟️', colors: ['#FF7A45', '#FFC15E'] },
};

export const priceLabel = (n?: number) => (n ? '$'.repeat(n) : undefined);

export function durationLabel(mins?: number) {
  if (!mins) return undefined;
  if (mins < 60) return `${mins} min`;
  const h = mins / 60;
  return h >= 7 ? 'Full day' : `${Number.isInteger(h) ? h : h.toFixed(1)} hours`;
}

/** Where the data came from, e.g. "Sample ratings from Google". */
export function SourceNote({ place }: { place: Pick<PlaceResult, 'provider' | 'sample'> }) {
  return (
    <ThemedText type="caption" themeColor="textSecondary">
      {place.sample ? `Sample data · ratings and reviews will come from ${place.provider}` : `From ${place.provider}`}
    </ThemedText>
  );
}

export function SampleTag() {
  const theme = useTheme();
  return (
    <View style={[styles.sample, { backgroundColor: theme.warningSoft }]}>
      <ThemedText style={[styles.sampleText, { color: theme.warning }]}>SAMPLE</ThemedText>
    </View>
  );
}

export function Stars({ rating, count }: { rating?: number; count?: number }) {
  const theme = useTheme();
  if (rating == null) return null;
  return (
    <ThemedText type="small">
      <ThemedText type="smallBold" style={{ color: theme.warning }}>
        ★ {rating.toFixed(1)}
      </ThemedText>
      {count ? <ThemedText type="small" themeColor="textSecondary">{` (${count.toLocaleString('en-US')})`}</ThemedText> : null}
    </ThemedText>
  );
}

export function PlaceImage({
  photo,
  category,
  style,
  big,
}: {
  photo?: PlacePhoto;
  category: PlaceCategory;
  style?: StyleProp<ViewStyle>;
  big?: boolean;
}) {
  const c = CATEGORY[category];
  if (photo) {
    return (
      <Image
        source={photo.source}
        accessibilityLabel={photo.alt}
        contentFit="cover"
        transition={150}
        style={[styles.img, style as object]}
      />
    );
  }
  return (
    <LinearGradient colors={c.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.img, styles.ph, style]}>
      <ThemedText style={{ fontSize: big ? 56 : 26, lineHeight: big ? 66 : 32 }}>{c.emoji}</ThemedText>
    </LinearGradient>
  );
}

/** One place in a list: photo, name, rating, cuisine and price, one-line pitch. */
export function PlaceRow({ place, onPress }: { place: PlaceResult; onPress: () => void }) {
  const theme = useTheme();
  const meta = [place.cuisine ?? CATEGORY[place.category].label, priceLabel(place.priceLevel), place.neighborhood]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.rating ?? ''} stars`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}>
      <PlaceImage photo={place.photo} category={place.category} style={styles.thumb} />
      <View style={styles.rowText}>
        <View style={styles.nameLine}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.flex}>
            {place.name}
          </ThemedText>
          {place.sample ? <SampleTag /> : null}
        </View>
        <Stars rating={place.rating} count={place.reviewCount} />
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {meta}
        </ThemedText>
        {place.summary ? (
          <ThemedText type="small" numberOfLines={2}>
            {place.summary}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A bookable tour, shown as a wide card with its photo and price. */
export function TourCard({ place, onPress }: { place: PlaceResult; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={place.name} onPress={onPress} style={styles.tourWrap}>
      {({ pressed }) => (
        <Card style={[styles.tour, { opacity: pressed ? 0.8 : 1 }]}>
          <PlaceImage photo={place.photo} category="tour" style={styles.tourImg} />
          <View style={styles.nameLine}>
            <ThemedText type="smallBold" numberOfLines={2} style={styles.flex}>
              {place.name}
            </ThemedText>
          </View>
          <Stars rating={place.rating} count={place.reviewCount} />
          <ThemedText type="small" themeColor="textSecondary">
            {[durationLabel(place.durationMinutes), place.priceCents != null ? `from ${formatMoney(place.priceCents, place.currency)}` : null]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
          {place.sample ? <SampleTag /> : null}
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  img: { borderRadius: Radius.md, overflow: 'hidden' },
  ph: { alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 84, height: 84 },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  sample: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, alignSelf: 'flex-start' },
  sampleText: { fontSize: 10, lineHeight: 14, fontWeight: '700', letterSpacing: 0.6 },
  tourWrap: { width: 232 },
  tour: { padding: Spacing.two, gap: 4, flex: 1 },
  tourImg: { width: '100%', height: 128 },
});
