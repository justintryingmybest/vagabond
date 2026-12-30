/** Web: whether a view is scrolled into view and the tab is showing. See use-on-screen.ts. */
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

type ViewRef = ComponentRef<typeof View>;

export function useOnScreen(ref: RefObject<ViewRef | null>): boolean {
  const [inView, setInView] = useState(false);
  const [shown, setShown] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  useEffect(() => {
    const el = ref.current as unknown as Element | null;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver(([e]) => setInView(e.isIntersecting), {
      threshold: 0.3,
    });
    o.observe(el);
    const vis = () => setShown(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', vis);
    return () => {
      o.disconnect();
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ref]);
  return inView && shown;
}
