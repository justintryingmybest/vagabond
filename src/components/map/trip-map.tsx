/**
 * iOS/Android map. Uses Apple Maps on iOS (free, no API key) through
 * react-native-maps; Android would need a Google Maps key.
 */
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline } from 'react-native-maps';

import { useTheme } from '@/hooks/use-theme';
import type { LatLng } from '@/lib/types';

import { AREA_COLORS, type TripMapProps } from './types';

export function TripMap({
  markers = [],
  showRoute = false,
  routes = [],
  areas = [],
  draft = [],
  onPress,
  height = 220,
  initialCenter = { lat: 38.72, lng: -9.14 },
  initialZoom = 4,
  initialView,
  focus,
}: TripMapProps) {
  const theme = useTheme();
  const ref = useRef<MapView>(null);
  const fitMarkers = markers.filter((m) => !m.noFit);
  const fitKey = fitMarkers.map((m) => m.id).join('|') + areas.map((a) => a.id).join('|');

  // Fly to a picked place.
  useEffect(() => {
    if (focus?.points.length) ref.current?.animateToRegion(regionFor(focus.points), 800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  useEffect(() => {
    const coords = [...fitMarkers.map((m) => m.location), ...areas.flatMap((a) => a.points)].map(
      (p) => ({ latitude: p.lat, longitude: p.lng }),
    );
    if (coords.length > 0) {
      ref.current?.fitToCoordinates(coords, {
        edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
        animated: false,
      });
    }
    // Refit only when the set of things on the map changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  const delta = 360 / 2 ** initialZoom;

  return (
    <View style={[styles.box, { height, borderColor: theme.border }]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={
          initialView?.length
            ? regionFor(initialView)
            : {
                latitude: initialCenter.lat,
                longitude: initialCenter.lng,
                latitudeDelta: delta,
                longitudeDelta: delta,
              }
        }
        onPress={(e) =>
          onPress?.({
            lat: e.nativeEvent.coordinate.latitude,
            lng: e.nativeEvent.coordinate.longitude,
          })
        }>
        {areas.map((a, i) => (
          <Polygon
            key={a.id}
            coordinates={a.points.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={AREA_COLORS[i % AREA_COLORS.length]}
            fillColor={`${AREA_COLORS[i % AREA_COLORS.length]}33`}
            strokeWidth={2}
          />
        ))}
        {draft.length > 1 ? (
          <Polyline
            coordinates={draft.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={theme.tint}
            strokeWidth={2}
            lineDashPattern={[6, 4]}
          />
        ) : null}
        {draft.map((p, i) => (
          <Marker
            key={`draft-${i}`}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            anchor={{ x: 0.5, y: 0.5 }}>
            <View style={[styles.vertex, { borderColor: theme.tint }]} />
          </Marker>
        ))}
        {showRoute && markers.length > 1 ? (
          <Polyline
            coordinates={markers.map((m) => ({ latitude: m.location.lat, longitude: m.location.lng }))}
            strokeColor={theme.tint}
            strokeWidth={3}
          />
        ) : null}
        {[...routes]
          .filter((r) => r.points.length > 1)
          .sort((a, b) => Number(!!b.faint) - Number(!!a.faint))
          .map((r) => (
            <Polyline
              key={`route-${r.id}`}
              coordinates={r.points.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
              strokeColor={r.faint ? `${r.color}44` : r.color}
              strokeWidth={3}
            />
          ))}
        {markers.map((m, i) => (
          <Marker
            key={m.id}
            zIndex={i}
            coordinate={{ latitude: m.location.lat, longitude: m.location.lng }}
            title={m.onPress ? undefined : m.title}
            onPress={m.onPress}
            anchor={{ x: 0.5, y: 0.5 }}>
            {m.variant === 'place' ? (
              <View style={styles.place} accessibilityRole="button" accessibilityLabel={m.title}>
                <View style={[styles.placeDot, { backgroundColor: m.color ?? theme.tint }]} />
                <Text style={styles.placeText}>{m.label}</Text>
              </View>
            ) : (
              <View style={[styles.pin, { backgroundColor: m.color ?? theme.tint, opacity: m.muted ? 0.4 : 1 }]}>
                <Text style={styles.pinText}>{m.label}</Text>
              </View>
            )}
          </Marker>
        ))}
      </MapView>
    </View>
  );
}

/** A region that fits the points with some margin; a single point gets a city-sized view. */
function regionFor(pts: LatLng[]) {
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const [s, n, w, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  return {
    latitude: (s + n) / 2,
    longitude: (w + e) / 2,
    latitudeDelta: Math.min(170, Math.max(0.15, (n - s) * 1.3)),
    longitudeDelta: Math.min(360, Math.max(0.15, (e - w) * 1.3)),
  };
}

const styles = StyleSheet.create({
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingLeft: 8,
    paddingRight: 10,
    borderRadius: 14,
    backgroundColor: '#fff',
    shadowColor: '#141821',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  placeDot: { width: 8, height: 8, borderRadius: 4 },
  placeText: { color: '#141821', fontSize: 13, fontWeight: '600' },
  box: { borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  pin: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  pinText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  vertex: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, backgroundColor: '#fff' },
});
