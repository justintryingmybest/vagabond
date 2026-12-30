import { Platform, Share } from 'react-native';

/**
 * Share a link with the system share sheet, or copy it on desktop browsers.
 * Returns a short status to show, or null when the share sheet handled it.
 */
export async function shareLink(url: string, message: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    const nav = globalThis.navigator as Navigator | undefined;
    if (nav?.share) {
      try {
        await nav.share({ text: message, url });
        return null;
      } catch {
        // Cancelled or blocked: fall back to copying.
      }
    }
    if (nav?.clipboard) {
      await nav.clipboard.writeText(url);
      return 'Link copied';
    }
    return url;
  }
  await Share.share(Platform.OS === 'ios' ? { message, url } : { message: `${message} ${url}` });
  return null;
}
