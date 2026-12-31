import type { Area } from '@/lib/geo';
import type { LatLng } from '@/lib/types';

export type MapMarker = {
  id: string;
  location: LatLng;
  /** Short text inside the pin, e.g. the stop number. */
  label: string;
  title: string;
  /** Dims the pin, e.g. a stop the current user is skipping. */
  muted?: boolean;
  /** Pin color, e.g. the color of the trip leg it's in. Defaults to the theme tint. */
  color?: string;
  /** Called when the pin is tapped. */
  onPress?: () => void;
  /** A place to pick (white pill with a colored dot) rather than a numbered stop. */
  variant?: 'place';
  /** Leave the pin out when fitting the view, e.g. the starting pins spread across the world. */
  noFit?: boolean;
};

export type TripMapProps = {
  markers?: MapMarker[];
  /** Draw a line through the markers in order. */
  showRoute?: boolean;
  /** Lines drawn in their own color, e.g. one per day of a trip. Faint ones sit behind. */
  routes?: { id: string; color: string; points: LatLng[]; faint?: boolean }[];
  areas?: Area[];
  /** Points of an area being drawn right now. */
  draft?: LatLng[];
  /** Called with the tapped location; used for drawing areas. */
  onPress?: (at: LatLng) => void;
  height?: number;
  /** Initial view when there is nothing to fit to. */
  initialCenter?: LatLng;
  initialZoom?: number;
  /** Initial view that fits these points; wins over initialCenter/initialZoom. */
  initialView?: LatLng[];
  /** Move the view to fit these points whenever `key` changes, e.g. after a search. */
  focus?: { key: string; points: LatLng[] };
};

export const AREA_COLORS = ['#0A66FF', '#E0457B', '#1F9D55', '#C27803', '#7C4DFF'];
