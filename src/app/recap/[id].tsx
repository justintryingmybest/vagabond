/** Share composer: turn a published trip into a story card or sticker image, with the traveler's own photos. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { Screen } from '@/components/screen';
import { VideoPreview } from '@/components/video-preview';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAccountGate } from '@/data/account-gate';
import { tripLink, useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { MAX_STORY_PHOTOS, recapSupported, renderRecap, saveImage, shareImage } from '@/lib/recap-image';
import { MAX_VIDEO_PHOTOS, renderRouteVideo, shareVideo, videoSupported, type VideoResult } from '@/lib/recap-video';
import { photoSrc, tripPhotos } from '@/lib/photos';
import { photoUploadsBase } from '@/lib/supabase-config';
import { PAGE_RECAP_PHOTOS, recapPhotoPaths } from '@/lib/recap';
import type { Trip } from '@/lib/types';
import { shareLink } from '@/lib/share';

type Kind = 'story' | 'sticker' | 'video';

const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: 'story', label: 'Story card', hint: `Map, stats and up to ${MAX_STORY_PHOTOS} photos on one card.` },
  { id: 'sticker', label: 'Sticker', hint: 'See-through route and stats. Lay it over your own photo or clip in Instagram or TikTok.' },
  {
    id: 'video',
    label: 'Route video',
    hint: `The dot travels your route and cuts to your photos and clips along the way. Add up to ${MAX_VIDEO_PHOTOS} in trip order.`,
  },
];

export default function RecapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useTrips();
  const needAccount = useAccountGate();
  const theme = useTheme();
  const trip = store.getTrip(id);
  const [kind, setKind] = useState<Kind>('story');
  const [voiceOver, setVoiceOver] = useState(false);
  const [video, setVideo] = useState<(VideoResult & { url: string }) | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const [showCost, setShowCost] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  const link = trip ? tripLink(trip) : '';
  const shortLink = link.replace(/^https?:\/\//, '');

  useEffect(() => {
    if (!trip || !recapSupported || kind === 'video') return;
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

  // Start with the photos already on the trip's stops, so a recap works in one tap.
  const tripId = trip?.id;
  useEffect(() => {
    if (!trip || !recapSupported) return;
    const list = tripPhotos(trip, '', photoUploadsBase).slice(0, MAX_VIDEO_PHOTOS);
    if (!list.length) return;
    let cancelled = false;
    Promise.all(
      list.map(async ({ src }) => {
        const res = await fetch(src);
        if (!res.ok) return null;
        const blob = await res.blob();
        return new File([blob], src.split('/').pop() ?? 'photo.jpg', { type: blob.type || 'image/jpeg' });
      }),
    )
      .then((files) => {
        if (cancelled) return;
        const ok = files.filter((f): f is File => !!f);
        if (ok.length) setPhotos((cur) => (cur.length ? cur : ok));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // Only when a different trip opens; a later pick replaces these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  // A changed photo or pacing makes the old video out of date.
  useEffect(() => setVideo(null), [photos, voiceOver]);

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
          <Button label="Publish trip" onPress={() => !needAccount('publish') && store.publish(trip.id)} />
        </View>
      </Screen>
    );
  }

  const fileBase = `tripfork-${trip.slug ?? trip.id}-${kind}.png`;
  const pickPhotos = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = kind === 'video' ? 'image/*,video/*' : 'image/*';
    input.multiple = true;
    const max = kind === 'video' ? MAX_VIDEO_PHOTOS : MAX_STORY_PHOTOS;
    input.onchange = () => setPhotos(Array.from(input.files ?? []).slice(0, max));
    input.click();
  };
  const copyLink = () => navigator.clipboard?.writeText(link).catch(() => undefined);
  const makeVideo = async () => {
    setStatus(null);
    setRecording(0);
    try {
      const out = await renderRouteVideo({
        trip,
        handle: store.me.handle,
        link: shortLink,
        photos,
        voiceOver,
        onProgress: setRecording,
      });
      if (!out) setStatus('This browser can’t record video. Try Safari or Chrome.');
      else setVideo({ ...out, url: URL.createObjectURL(out.blob) });
    } finally {
      setRecording(null);
    }
  };
  const isVideo = kind === 'video';
  const maxPhotos = isVideo ? MAX_VIDEO_PHOTOS : MAX_STORY_PHOTOS;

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

          <View style={[styles.preview, { backgroundColor: kind === 'sticker' ? '#6B5A7E' : theme.backgroundElement }]}>
            {isVideo ? (
              video ? (
                <VideoPreview uri={video.url} label="Preview of the route video" />
              ) : recording !== null ? (
                <View style={styles.center}>
                  <ActivityIndicator />
                  <ThemedText type="small" themeColor="textSecondary">{`Making your video… ${Math.round(recording * 100)}%`}</ThemedText>
                </View>
              ) : (
                <View style={styles.center}>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                    {videoSupported ? 'Pick your photos, then make the video. It takes about as long as the video plays.' : 'This browser can’t record video. Try Safari or Chrome.'}
                  </ThemedText>
                  {videoSupported ? <Button label="Make video" onPress={makeVideo} /> : null}
                </View>
              )
            ) : image ? (
              <Image source={{ uri: image.url }} style={styles.image} accessibilityLabel={`Preview of the ${kind} image`} />
            ) : (
              <ActivityIndicator />
            )}
          </View>

          {trip.authorId === store.currentUserId ? (
            <PageRecapSettings trip={trip} onChange={(recap) => store.setRecap(trip.id, recap)} />
          ) : null}

          <SectionTitle>Options</SectionTitle>
          <Card>
            {kind !== 'sticker' ? (
              <View style={styles.row}>
                <ThemedText type="small" style={styles.flex}>
                  {mediaLabel(photos, maxPhotos, isVideo)}
                </ThemedText>
                <Button variant="secondary" label={photos.length ? 'Change' : 'Add photos'} onPress={pickPhotos} />
              </View>
            ) : null}
            {isVideo ? (
              <View style={styles.row}>
                <View style={styles.flex}>
                  <ThemedText type="small">Voice-over pacing</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Holds each stop about 4 seconds so you can talk over it in TikTok or Reels.
                  </ThemedText>
                </View>
                <Switch value={voiceOver} onValueChange={setVoiceOver} accessibilityLabel="Voice-over pacing" />
              </View>
            ) : (
              <View style={styles.row}>
                <ThemedText type="small" style={styles.flex}>
                  Show what it cost per person
                </ThemedText>
                <Switch value={showCost} onValueChange={setShowCost} accessibilityLabel="Show what it cost per person" />
              </View>
            )}
          </Card>

          <View style={styles.actions}>
            {isVideo ? (
              video ? (
                <>
                  <Button
                    label="Share video"
                    onPress={async () => {
                      copyLink();
                      setStatus(await shareVideo(video, `tripfork-${trip.slug ?? trip.id}-route.${video.ext}`));
                    }}
                  />
                  <Button variant="secondary" label="Make again" onPress={makeVideo} />
                </>
              ) : null
            ) : (
              <>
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
              </>
            )}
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

/** What visitors see at the top of the trip page: which photos, which version first, or none. Author only. */
function PageRecapSettings({ trip, onChange }: { trip: Trip; onChange: (recap: NonNullable<Trip['recap']>) => void }) {
  const theme = useTheme();
  const settings = trip.recap ?? {};
  const all = tripPhotos(trip, '', photoUploadsBase).map((p) => p.ref).filter((p, i, a) => a.indexOf(p) === i);
  const chosen = new Set(recapPhotoPaths(trip));
  const toggle = (path: string) => {
    const next = new Set(chosen);
    if (next.has(path)) next.delete(path);
    else if (next.size < PAGE_RECAP_PHOTOS) next.add(path);
    onChange({ ...settings, photos: all.filter((p) => next.has(p)) });
  };
  return (
    <>
      <SectionTitle>On your trip page</SectionTitle>
      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <ThemedText type="small">Show a recap at the top</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Visitors can watch and share it, never edit it. Costs and booking details are never shown.
            </ThemedText>
          </View>
          <Switch
            value={!settings.hidden}
            onValueChange={(on) => onChange({ ...settings, hidden: !on })}
            accessibilityLabel="Show a recap at the top of the trip page"
          />
        </View>
        {!settings.hidden ? (
          <>
            <View style={styles.row}>
              <ThemedText type="small" style={styles.flex}>
                Plays first
              </ThemedText>
              {(['video', 'story'] as const).map((k) => {
                const on = (settings.style ?? 'video') === k;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => onChange({ ...settings, style: k })}
                    style={[styles.kind, { borderColor: on ? theme.text : theme.border, backgroundColor: on ? theme.text : 'transparent' }]}>
                    <ThemedText type="small" style={{ color: on ? theme.background : theme.text }}>
                      {k === 'video' ? 'Route video' : 'Story card'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            {all.length ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  {`Photos in it (${chosen.size} of up to ${PAGE_RECAP_PHOTOS}). Tap to add or take out.`}
                </ThemedText>
                <View style={styles.thumbs}>
                  {all.map((p) => {
                    const src = photoSrc(p, '', photoUploadsBase);
                    const on = chosen.has(p);
                    return src ? (
                      <Pressable
                        key={p}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`Use ${p.split('/').pop()} in the recap`}
                        onPress={() => toggle(p)}
                        style={[styles.thumb, { borderColor: on ? theme.tint : 'transparent', opacity: on ? 1 : 0.45 }]}>
                        <Image source={{ uri: src }} style={styles.thumbImg} />
                      </Pressable>
                    ) : null;
                  })}
                </View>
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Add photos to your stops and they’ll show here. Without photos, the recap plays your route and stop names.
              </ThemedText>
            )}
          </>
        ) : null}
      </Card>
    </>
  );
}

function mediaLabel(files: File[], max: number, withClips: boolean): string {
  const picked = files.slice(0, max);
  const clips = withClips ? picked.filter((f) => f.type.startsWith('video/')).length : 0;
  const photos = picked.filter((f) => !f.type.startsWith('video/')).length;
  if (!photos && !clips) return withClips ? `Add up to ${max} photos and video clips from your trip` : `Add up to ${max} photos from your trip`;
  const parts = [];
  if (photos) parts.push(`${photos} photo${photos > 1 ? 's' : ''}`);
  if (clips) parts.push(`${clips} clip${clips > 1 ? 's' : ''}`);
  return `${parts.join(' and ')} from your trip`;
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.three },
  kind: { borderWidth: 1, borderRadius: 22, minHeight: 44, paddingHorizontal: Spacing.three, justifyContent: 'center' },
  preview: { marginTop: Spacing.three, borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: Spacing.three, minHeight: 300 },
  image: { width: 270, height: 480, borderRadius: 20 },
  center: { alignItems: 'center', gap: Spacing.three, maxWidth: 300 },
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  gapTop: { marginTop: Spacing.two },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, paddingVertical: Spacing.two },
  thumb: { borderWidth: 3, borderRadius: 12, overflow: 'hidden' },
  thumbImg: { width: 64, height: 86 },
});
