/** Share composer: turn a published trip into a story card or sticker image, with the traveler's own photos. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { tripLink, useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { recapSupported, renderRecap, saveImage, shareImage, type RecapKind } from '@/lib/recap-image';
import { shareLink } from '@/lib/share';

const KINDS: { id: RecapKind; label: string; hint: string }[] = [
  { id: 'story', label: 'Story card', hint: 'Map, stats and up to 3 photos on one card.' },
  { id: 'sticker', label: 'Sticker', hint: 'See-through route and stats. Lay it over your own photo or clip in Instagram or TikTok.' },
];

export default function RecapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useTrips();
  const theme = useTheme();
  const trip = store.getTrip(id);
  const [kind, setKind] = useState<RecapKind>('story');
  const [showCost, setShowCost] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  const link = trip ? tripLink(trip) : '';
  const shortLink = link.replace(/^https?:\/\//, '');

  useEffect(() => {
    if (!trip || !recapSupported) return;
    let cancelled = false;
    renderRecap({ kind, trip, handle: store.me.handle, link: shortLink, photos, showCost }).then((blob) => {
      if (cancelled || !blob) return;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setImage({ blob, url });
    });
    return () => {
      cancelled = true;
    };
  }, [trip, kind, showCost, photos, store.me.handle, shortLink]);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  if (!trip) {
    return (
      <Screen inTabs={false} title="Trip not found">
        <ThemedText themeColor="textSecondary">This trip may have been deleted.</ThemedText>
      </Screen>
    );
  }
  if (!trip.publishedAt) {
    return (
      <Screen inTabs={false} title="Publish first">
        <ThemedText themeColor="textSecondary">Publish the trip so the link in your recap opens for everyone.</ThemedText>
        <View style={styles.actions}>
          <Button label="Publish trip" onPress={() => store.publish(trip.id)} />
        </View>
      </Screen>
    );
  }

  const fileBase = `tripfork-${trip.slug ?? trip.id}-${kind}.png`;
  const pickPhotos = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = () => setPhotos(Array.from(input.files ?? []).slice(0, 3));
    input.click();
  };
  const copyLink = () => navigator.clipboard?.writeText(link).catch(() => undefined);

  return (
    <Screen inTabs={false} title="Share your trip" subtitle={trip.title}>
      <Stack.Screen options={{ title: 'Share recap' }} />

      {!recapSupported ? (
        <Card style={styles.gapTop}>
          <ThemedText type="small">
            Story images are made on the TripFork website for now. You can still share the trip link.
          </ThemedText>
          <Button label="Share link" onPress={async () => setStatus(await shareLink(link, `${trip.title} on TripFork`))} />
        </Card>
      ) : (
        <>
          <View style={styles.kinds}>
            {KINDS.map((k) => {
              const on = k.id === kind;
              return (
                <Pressable
                  key={k.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setKind(k.id)}
                  style={[
                    styles.kind,
                    { borderColor: on ? theme.text : theme.border, backgroundColor: on ? theme.text : 'transparent' },
                  ]}>
                  <ThemedText type="smallBold" style={{ color: on ? theme.background : theme.text }}>
                    {k.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
            {KINDS.find((k) => k.id === kind)?.hint}
          </ThemedText>

          <View style={[styles.preview, { backgroundColor: kind === 'sticker' ? '#4A5A78' : theme.backgroundElement }]}>
            {image ? (
              <Image source={{ uri: image.url }} style={styles.image} accessibilityLabel={`Preview of the ${kind} image`} />
            ) : (
              <ActivityIndicator />
            )}
          </View>

          <SectionTitle>Options</SectionTitle>
          <Card>
            {kind === 'story' ? (
              <View style={styles.row}>
                <ThemedText type="small" style={styles.flex}>
                  {photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''} from your trip` : 'Add up to 3 photos from your trip'}
                </ThemedText>
                <Button variant="secondary" label={photos.length ? 'Change' : 'Add photos'} onPress={pickPhotos} />
              </View>
            ) : null}
            <View style={styles.row}>
              <ThemedText type="small" style={styles.flex}>
                Show what it cost per person
              </ThemedText>
              <Switch value={showCost} onValueChange={setShowCost} accessibilityLabel="Show what it cost per person" />
            </View>
          </Card>

          <View style={styles.actions}>
            <Button
              label="Share image"
              onPress={async () => {
                if (!image) return;
                copyLink(); // ready to paste into Instagram's link sticker
                setStatus(await shareImage(image.blob, fileBase));
              }}
            />
            <Button
              variant="secondary"
              label="Save image"
              onPress={() => {
                if (!image) return;
                saveImage(image.blob, fileBase);
                setStatus('Image saved.');
              }}
            />
            <Button
              variant="secondary"
              label="Copy link"
              onPress={async () => {
                await copyLink();
                setStatus(`Copied ${shortLink}`);
              }}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
            {Platform.OS === 'web'
              ? 'Your trip link is copied when you share, so you can paste it into a link sticker.'
              : ''}
          </ThemedText>
        </>
      )}
      {status ? (
        <ThemedText type="small" style={[styles.gapTop, { color: theme.tint }]}>
          {status}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.three },
  kind: { borderWidth: 1, borderRadius: 22, minHeight: 44, paddingHorizontal: Spacing.three, justifyContent: 'center' },
  preview: { marginTop: Spacing.three, borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: Spacing.three, minHeight: 300 },
  image: { width: 270, height: 480, borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  gapTop: { marginTop: Spacing.two },
});
