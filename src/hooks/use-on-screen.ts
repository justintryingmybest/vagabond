/**
 * Whether a view is on screen and the app is in front. Used to run small
 * animations only while someone can see them, to save the phone's battery.
 * iOS: checks the view's position every second (cheap; no scroll events needed).
 */
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { AppState, Dimensions, type View } from 'react-native';

export type ViewRef = ComponentRef<typeof View>;

export function useOnScreen(ref: RefObject<ViewRef | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    let active = AppState.currentState === 'active';
    const check = () => {
      const v = ref.current;
      if (!v || !active) return setSeen(false);
      v.measureInWindow((_x, y, _w, h) => {
        const H = Dimensions.get('window').height;
        setSeen(h > 0 && y < H && y + h > 0);
      });
    };
    const sub = AppState.addEventListener('change', (s) => {
      active = s === 'active';
      check();
    });
    check();
    const t = setInterval(check, 1000);
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [ref]);
  return seen;
}
