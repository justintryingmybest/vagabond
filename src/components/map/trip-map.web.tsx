/**
 * Web map. MapLibre GL with free OpenFreeMap tiles (no key, no account).
 * If the tile style can't be loaded (offline, blocked host), it falls back to a
 * plain background so pins and drawn areas still work.
 */
import 'maplibre-gl/dist/maplibre-gl.css';

import maplibregl, { type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { bounds } from '@/lib/geo';
import type { LatLng } from '@/lib/types';

import { AREA_COLORS, type TripMapProps } from './types';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#ECEAF2' } }],
};

let stylePromise: Promise<StyleSpecification | string> | null = null;
function loadStyle() {
  stylePromise ??= fetch(STYLE_URL, { signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : FALLBACK_STYLE))
    .catch(() => FALLBACK_STYLE);
  return stylePromise;
}

type FC = GeoJSON.FeatureCollection;
const fc = (features: GeoJSON.Feature[]): FC => ({ type: 'FeatureCollection', features });
const ring = (pts: LatLng[]) => [...pts, pts[0]].map((p) => [p.lng, p.lat]);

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
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const pins = useRef<maplibregl.Marker[]>([]);
  // Place pins that would overlap are folded into the first one, which shows "+n" and zooms in when tapped.
  const declutter = useRef<() => void>(() => {});
  const onPressRef = useRef(onPress);
  const [ready, setReady] = useState(false);
  onPressRef.current = onPress;

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    loadStyle().then((style) => {
      if (cancelled || !el.current) return;
      const m = new maplibregl.Map({
        container: el.current,
        style,
        ...(initialView?.length
          ? { bounds: viewBounds(initialView), fitBoundsOptions: { padding: { top: 40, bottom: 40, left: 90, right: 90 }, maxZoom: 12 } }
          : { center: [initialCenter.lng, initialCenter.lat] as [number, number], zoom: initialZoom }),
        attributionControl: { compact: true },
      });
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      m.on('click', (e) => onPressRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
      m.on('move', () => declutter.current());
      m.on('load', () => {
        m.addSource('areas', { type: 'geojson', data: fc([]) });
        m.addSource('route', { type: 'geojson', data: fc([]) });
        m.addSource('draft', { type: 'geojson', data: fc([]) });
        m.addLayer({
          id: 'areas-fill',
          type: 'fill',
          source: 'areas',
          paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.18 },
        });
        m.addLayer({
          id: 'areas-line',
          type: 'line',
          source: 'areas',
          paint: { 'line-color': ['get', 'color'], 'line-width': 2 },
        });
        m.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], theme.tint],
            'line-width': 3,
            'line-opacity': ['coalesce', ['get', 'opacity'], 0.8],
          },
        });
        m.addLayer({
          id: 'draft-line',
          type: 'line',
          source: 'draft',
          filter: ['==', '$type', 'LineString'],
          paint: { 'line-color': theme.tint, 'line-width': 2, 'line-dasharray': [2, 1.5] },
        });
        m.addLayer({
          id: 'draft-points',
          type: 'circle',
          source: 'draft',
          filter: ['==', '$type', 'Point'],
          paint: {
            'circle-radius': 5,
            'circle-color': '#fff',
            'circle-stroke-color': theme.tint,
            'circle-stroke-width': 2,
          },
        });
        setReady(true);
      });
      map.current = m;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // Map instance is created once; later prop changes update its sources.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (m.getSource('areas') as GeoJSONSource).setData(
      fc(
        areas
          .filter((a) => a.points.length >= 3)
          .map((a, i) => ({
            type: 'Feature',
            properties: { color: AREA_COLORS[i % AREA_COLORS.length] },
            geometry: { type: 'Polygon', coordinates: [ring(a.points)] },
          })),
      ),
    );
    (m.getSource('route') as GeoJSONSource).setData(
      fc([
        ...(showRoute && markers.length > 1
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: markers.map((x) => [x.location.lng, x.location.lat]),
                },
              },
            ]
          : []),
        // Faint lines first, so the highlighted ones draw on top.
        ...[...routes]
          .filter((r) => r.points.length > 1)
          .sort((a, b) => Number(!!b.faint) - Number(!!a.faint))
          .map((r) => ({
            type: 'Feature' as const,
            properties: { color: r.color, opacity: r.faint ? 0.25 : 0.85 },
            geometry: { type: 'LineString' as const, coordinates: r.points.map((p) => [p.lng, p.lat]) },
          })),
      ]),
    );
    (m.getSource('draft') as GeoJSONSource).setData(
      fc([
        ...(draft.length > 1
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: draft.map((p) => [p.lng, p.lat]),
                },
              },
            ]
          : []),
        ...draft.map((p) => ({
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
        })),
      ]),
    );

    pins.current.forEach((p) => p.remove());
    const places: {
      x: (typeof markers)[number];
      el: HTMLDivElement;
      badge: HTMLSpanElement;
      hidden: LatLng[];
      pin?: maplibregl.Marker;
    }[] = [];
    pins.current = markers.map((x) => {
      const dot = document.createElement('div');
      dot.textContent = x.label;
      dot.title = x.title;
      dot.setAttribute('aria-label', x.title);
      Object.assign(dot.style, {
        minWidth: '24px',
        height: '24px',
        padding: '0 6px',
        boxSizing: 'border-box',
        borderRadius: '12px',
        border: '2px solid #fff',
        background: x.color ?? theme.tint,
        color: '#fff',
        font: '700 12px system-ui, sans-serif',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 1px 3px rgba(0,0,0,.3)',
        opacity: x.muted ? '0.45' : '1',
      });
      if (x.variant === 'place') {
        dot.textContent = '';
        const spot = document.createElement('span');
        Object.assign(spot.style, { width: '8px', height: '8px', borderRadius: '4px', background: x.color ?? theme.tint, flex: 'none' });
        const badge = document.createElement('span');
        Object.assign(badge.style, { color: '#6B7180', fontWeight: '500', display: 'none' });
        dot.append(spot, document.createTextNode(x.label), badge);
        places.push({ x, el: dot, badge, hidden: [] });
        Object.assign(dot.style, {
          height: '28px',
          padding: '0 10px 0 8px',
          gap: '6px',
          borderRadius: '14px',
          border: 'none',
          background: '#fff',
          color: '#141821',
          font: '600 13px system-ui, sans-serif',
          boxShadow: '0 2px 8px rgba(20,24,33,.22)',
          whiteSpace: 'nowrap',
        });
      }
      if (x.onPress) {
        const press = x.onPress;
        dot.style.cursor = 'pointer';
        dot.setAttribute('role', 'button');
        dot.tabIndex = 0;
        // A pin standing in for overlapping ones zooms in to them first.
        const go = () => {
          const group = places.find((p) => p.el === dot)?.hidden ?? [];
          if (group.length) m.fitBounds(viewBounds([x.location, ...group]), { padding: 60, maxZoom: 12, duration: 800 });
          else press();
        };
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          go();
        });
        dot.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') go();
        });
      }
      const pin = new maplibregl.Marker({ element: dot }).setLngLat([x.location.lng, x.location.lat]).addTo(m);
      const place = places.find((p) => p.el === dot);
      if (place) place.pin = pin;
      return pin;
    });
    declutter.current = () => {
      const kept: { box: DOMRect | { left: number; right: number; top: number; bottom: number }; p: (typeof places)[number] }[] = [];
      for (const p of places) {
        const at = m.project([p.x.location.lng, p.x.location.lat]);
        const w = p.el.offsetWidth || 80;
        const box = { left: at.x - w / 2 - 4, right: at.x + w / 2 + 4, top: at.y - 18, bottom: at.y + 18 };
        const over = kept.find((k) => box.left < k.box.right && box.right > k.box.left && box.top < k.box.bottom && box.bottom > k.box.top);
        p.hidden = [];
        p.pin?.setOffset([0, 0]);
        // Zoomed in on a city, pins in the same spot can't be pulled apart by zooming: stack them instead.
        if (over && m.getZoom() >= 9) {
          const below = { ...box, top: over.box.bottom, bottom: over.box.bottom + 36 };
          p.pin?.setOffset([0, below.top + 18 - at.y]);
          p.el.style.visibility = 'visible';
          kept.push({ box: below, p });
        } else if (over) {
          over.p.hidden.push(p.x.location);
          p.el.style.visibility = 'hidden';
        } else {
          kept.push({ box, p });
          p.el.style.visibility = 'visible';
        }
      }
      for (const p of places) {
        p.badge.textContent = p.hidden.length ? `+${p.hidden.length}` : '';
        p.badge.style.display = p.hidden.length ? 'inline' : 'none';
      }
    };
    declutter.current();
  }, [ready, markers, routes, areas, draft, showRoute, theme.tint]);

  // Fit the view when the set of things on the map changes.
  const fitMarkers = markers.filter((x) => !x.noFit);
  const fitKey = fitMarkers.map((x) => x.id).join('|') + '/' + areas.map((a) => a.id).join('|');
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const pts = [...fitMarkers.map((x) => x.location), ...areas.flatMap((a) => a.points)];
    if (pts.length === 0) return;
    if (pts.length === 1) {
      m.jumpTo({ center: [pts[0].lng, pts[0].lat], zoom: 13 });
    } else {
      m.fitBounds(bounds(pts), { padding: 40, maxZoom: 14, duration: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  // Fly to a picked place.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !focus?.points.length) return;
    m.fitBounds(viewBounds(focus.points), { padding: 30, maxZoom: 12, duration: 800 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focus?.key]);

  return (
    <View style={[styles.box, { height, borderColor: theme.border }]}>
      <div ref={el} style={{ position: 'absolute', inset: 0 }} />
    </View>
  );
}

/** Bounds for fitting; a single point gets a small box around it. */
function viewBounds(pts: LatLng[]): [[number, number], [number, number]] {
  if (pts.length > 1) return bounds(pts);
  const p = pts[0];
  return [
    [p.lng - 0.1, p.lat - 0.08],
    [p.lng + 0.1, p.lat + 0.08],
  ];
}

const styles = StyleSheet.create({
  box: { borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
