/**
 * Links people type into trips (booking links) come from other users, so
 * treat them as untrusted: only plain https links to a real host are opened.
 * Anything else (javascript:, data:, http:, app schemes, look-alike tricks
 * with credentials in the URL) returns null and the app shows no link.
 * The database applies the same rule to public trips (0005_abuse_protection.sql).
 */
export function safeUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string' || raw.length > 2000) return null;
  const s = raw.trim();
  if (!/^https:\/\/[a-z0-9.-]+(:[0-9]+)?([/?#][^\s<>"]*)?$/i.test(s)) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** The site a link goes to, shown next to it so nobody taps blind ("viator.com"). */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
