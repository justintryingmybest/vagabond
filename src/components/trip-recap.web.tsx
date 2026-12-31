/**
 * The recap at the top of a published trip: the route video playing live
 * (or the story card), with a prompt to fork the trip and make your own.
 * Anyone can watch and share it; only the author edits it. Built from the
 * trip's public view only (recapView), so no prices, codes or private event
 * details ever reach it.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { tripLink } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { renderRecap, shareImage } from '@/lib/recap-image.web';
import { playRouteVideo, renderRouteVideo, shareVideo, videoSupported, type RoutePlayer, type VideoResult } from '@/lib/recap-video.web';
import { recapPhotos, recapView } from '@/lib/recap';
import { photoSrc } from '@/lib/photos';
import { photoUploadsBase } from '@/lib/supabase-config';
import type { Trip } from '@/lib/types';

import type { TripRecapProps } from './trip-recap';

const PLAYER_W = 252;
const PLAYER_H = (PLAYER_W * 16) / 9;

export function TripRecap({ trip, handle, role }: TripRecapProps) {
  const theme = useTheme();
  const view = useMemo(() => recapView(trip), [trip]);
  const picked = useMemo(() => recapPhotos(trip), [trip]);
  const paths = useMemo(() => picked.map((p) => p.path), [picked]);
  const reduceMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const [style, setStyle] = useState<'video' | 'story'>(
    reduceMotion || !videoSupported ? 'story' : (trip.recap?.style ?? 'video'),
  );
  const loaded = usePhotos(paths);
  const photos = loaded?.blobs ?? null;
  const photoStops = useMemo(() => loaded?.ok.map((i) => picked[i].stopId), [loaded, picked]);
  const link = tripLink(trip);
  const shortLink = link.replace(/^https?:\/\//, '');

  const [story, setStory] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!photos) return;
    let url = '';
    let cancelled = false;
    renderRecap({ kind: 'story', trip: view, handle, link: shortLink, photos, showCost: false }).then((blob) => {
      if (cancelled || !blob) return;
      url = URL.createObjectURL(blob);
      setStory({ blob, url });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [view, handle, shortLink, photos]);

  const [video, setVideo] = useState<(VideoResult & { url: string }) | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => () => {
    if (video) URL.revokeObjectURL(video.url);
  }, [video]);

  const copyLink = () => navigator.clipboard?.writeText(link).catch(() => undefined);
  const shareStory = async () => {
    if (!story) return;
    copyLink();
    setStatus(await shareImage(story.blob, `tripfork-${trip.slug ?? trip.id}-story.png`));
  };
  const makeVideo = async () => {
    if (!photos) return;
    setStatus(null);
    setRecording(0);
    try {
      const out = await renderRouteVideo({ trip: view, handle, link: shortLink, photos, photoStops, voiceOver: false, onProgress: setRecording });
      if (!out) setStatus('This browser can’t record video. Try Safari or Chrome.');
      else setVideo({ ...out, url: URL.createObjectURL(out.blob) });
    } finally {
      setRecording(null);
    }
  };

  const owner = role === 'owner';
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={styles.playerCol}>
          <View style={[styles.player, { backgroundColor: '#14142B' }]}>
            {!photos ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : style === 'video' ? (
              <LivePlayer trip={view} handle={handle} link={shortLink} photos={photos} photoStops={photoStops} />
            ) : story ? (
              <Image source={{ uri: story.url }} style={styles.media} accessibilityLabel={`Story card for ${trip.title}`} />
            ) : (
              <ActivityIndicator color="#FFFFFF" />
            )}
          </View>
          {videoSupported ? (
            <View style={styles.toggle}>
              {(['video', 'story'] as const).map((k) => {
                const on = k === style;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setStyle(k)}
                    style={[styles.chip, { borderColor: on ? theme.text : theme.border, backgroundColor: on ? theme.text : 'transparent' }]}>
                    <ThemedText type="small" style={{ color: on ? theme.background : theme.text }}>
                      {k === 'video' ? 'Route video' : 'Story card'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        <View style={styles.side}>
          <ThemedText type="caption" themeColor="textSecondary">
            {`TRIP RECAP · BY @${handle.toUpperCase()}`}
          </ThemedText>
          {owner ? (
            <>
              <ThemedText type="heading">Your trip’s recap</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Everyone who opens this trip sees this first. Choose its photos and which version plays, or share it to your story.
              </ThemedText>
              <View style={styles.buttons}>
                <Button label="Edit recap" onPress={() => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })} />
              </View>
            </>
          ) : (
            <>
              {role === 'visitor' ? (
                <>
                  <ThemedText type="heading">Fork this trip and make your own</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Change the dates and stops, then share a recap like this one with your own photos.
                  </ThemedText>
                </>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  Share it anywhere. It credits @{handle} and links back to this trip.
                </ThemedText>
              )}
              <View style={styles.buttons}>
                {role === 'visitor' ? (
                  <Button label="Fork this trip" onPress={() => router.push({ pathname: '/fork/[id]', params: { id: trip.slug ?? trip.id } })} />
                ) : null}
                <Button variant="secondary" label="Share recap" onPress={shareStory} />
                {videoSupported ? (
                  video ? (
                    <Button
                      variant="secondary"
                      label="Share video"
                      onPress={async () => {
                        copyLink();
                        setStatus(await shareVideo(video, `tripfork-${trip.slug ?? trip.id}-route.${video.ext}`));
                      }}
                    />
                  ) : (
                    <Button variant="secondary" label={recording !== null ? `Saving… ${Math.round(recording * 100)}%` : 'Save video'} onPress={recording !== null ? () => undefined : makeVideo} />
                  )
                ) : null}
              </View>
              {role === 'visitor' ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`Shared recaps credit @${handle} and link to this trip, so friends can fork it too.`}
                </ThemedText>
              ) : null}
            </>
          )}
          {status ? (
            <ThemedText type="small" style={{ color: theme.tint }}>
              {status}
            </ThemedText>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

/** The route video, drawn live on a canvas: it plays as soon as the photos load. Tap to pause. */
function LivePlayer({ trip, handle, link, photos, photoStops }: { trip: Trip; handle: string; link: string; photos: Blob[]; photoStops?: string[] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerRef = useRef<RoutePlayer | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(PLAYER_W * dpr);
    canvas.height = Math.round(PLAYER_H * dpr);
    let cancelled = false;
    let seen = true;
    let observer: IntersectionObserver | undefined;
    playRouteVideo(canvas, { trip, handle, link, photos, photoStops, voiceOver: false, photoMax: 720 }).then((p) => {
      if (cancelled) return p.stop();
      playerRef.current = p;
      if (!pausedRef.current) p.play();
      // Pause while scrolled out of view, to save the phone's battery.
      observer = new IntersectionObserver(([e]) => {
        seen = e.isIntersecting;
        if (!seen) p.pause();
        else if (!pausedRef.current) p.play();
      });
      observer.observe(canvas);
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      playerRef.current?.stop();
      playerRef.current = null;
      void seen;
    };
  }, [trip, handle, link, photos, photoStops]);

  const toggle = () => {
    const p = playerRef.current;
    if (!p) return;
    const next = !paused;
    pausedRef.current = next;
    setPaused(next);
    if (next) p.pause();
    else p.play();
  };

  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={paused ? 'Play the route video' : 'Pause the route video'} style={styles.media}>
      <canvas ref={canvasRef} aria-label={`Route video of ${trip.title}`} style={{ width: PLAYER_W, height: PLAYER_H, borderRadius: 18, display: 'block' }} />
      {paused ? (
        <View style={styles.pausedBadge} pointerEvents="none">
          <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
            ▶ Play
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Loads the trip's site photos as blobs, for the canvas. Null while loading; missing photos are skipped (`ok` lists the ones that loaded). */
function usePhotos(paths: string[]): { blobs: Blob[]; ok: number[] } | null {
  const key = paths.join('|');
  const [state, setState] = useState<{ key: string; blobs: Blob[]; ok: number[] } | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      paths.map((p) =>
        fetch(photoSrc(p, '', photoUploadsBase) ?? 'about:blank')
          .then((r) => (r.ok ? r.blob() : null))
          .catch(() => null),
      ),
    ).then((list) => {
      if (cancelled) return;
      const ok = list.flatMap((b, i) => (b && b.type.startsWith('image/') ? [i] : []));
      setState({ key, blobs: ok.map((i) => list[i] as Blob), ok });
    });
    return () => {
      cancelled = true;
    };
    // `key` stands for `paths`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state?.key === key ? state : null;
}

const styles = StyleSheet.create({
  card: { marginTop: Spacing.three, padding: Spacing.three },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four, alignItems: 'center', justifyContent: 'center' },
  playerCol: { alignItems: 'center', gap: Spacing.two },
  player: { width: PLAYER_W, height: PLAYER_H, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  media: { width: PLAYER_W, height: PLAYER_H },
  toggle: { flexDirection: 'row', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: 18, minHeight: 36, paddingHorizontal: Spacing.three, justifyContent: 'center' },
  side: { flexGrow: 1, flexBasis: 240, maxWidth: 420, gap: Spacing.two },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.one },
  pausedBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: PLAYER_H / 2 - 22,
    backgroundColor: 'rgba(20,20,43,0.75)',
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
