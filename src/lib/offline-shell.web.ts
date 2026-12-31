/**
 * Keeps TripFork's own files on the device (public/sw.js) so the Today view
 * opens without signal. Only turned on when someone keeps a trip on their
 * phone, and turned off again when no trips are kept.
 */
type SW = ServiceWorkerContainer;

const container = (): SW | undefined => {
  const nav = globalThis.navigator as Navigator | undefined;
  return nav && 'serviceWorker' in nav ? nav.serviceWorker : undefined;
};

/** Development builds serve files that change on every edit; don't keep them. */
export const offlineShellSupported = () => !!container() && !__DEV__ && globalThis.isSecureContext !== false;

/** Register the service worker and hand it the files this page has loaded. Returns false if it couldn't. */
export async function keepAppOffline(): Promise<boolean> {
  const sw = container();
  if (!sw || !offlineShellSupported()) return false;
  try {
    const reg = await sw.register('/sw.js', { scope: '/' });
    const worker = reg.active ?? (await sw.ready).active;
    const here = globalThis.location?.origin;
    const urls = new Set<string>(['/']);
    const add = (raw: string | null | undefined) => {
      if (!raw) return;
      try {
        const u = new URL(raw, here);
        if (u.origin === here && !u.search) urls.add(u.pathname);
      } catch {
        // not a URL
      }
    };
    // The app's scripts and styles, and everything else this page has loaded (fonts, photos).
    document.querySelectorAll('script[src]').forEach((el) => add(el.getAttribute('src')));
    document.querySelectorAll('link[href]').forEach((el) => add(el.getAttribute('href')));
    for (const e of performance.getEntriesByType('resource')) add(e.name);
    worker?.postMessage({ type: 'tripfork-keep', urls: [...urls] });
    return true;
  } catch {
    return false;
  }
}

/** Unregister it and delete what it kept. */
export async function dropAppOffline(): Promise<void> {
  const sw = container();
  if (!sw) return;
  try {
    const regs = await sw.getRegistrations();
    await Promise.all(regs.filter((r) => r.active?.scriptURL.endsWith('/sw.js')).map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('tripfork-shell-')).map((k) => caches.delete(k)));
  } catch {
    // best effort
  }
}

/** Whether the device seems to have a connection. */
export const isOnline = () => (globalThis.navigator as Navigator | undefined)?.onLine !== false;
