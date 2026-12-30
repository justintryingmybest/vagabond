/**
 * Cloudflare Turnstile bot check for the website. Renders nothing when no
 * site key is configured. Tokens work once, so the form calls `reset` after
 * each attempt and the widget fetches a fresh one.
 */
import { useEffect, useRef } from 'react';

import { turnstileSiteKey } from '@/lib/supabase-config';

import type { CaptchaProps } from './captcha';

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')));
    s.onerror = () => {
      loading = null;
      reject(new Error('Turnstile did not load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function Captcha({ round, onToken }: CaptchaProps) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  // A new round asks Turnstile for a fresh token.
  useEffect(() => {
    if (round > 0 && widget.current && window.turnstile) window.turnstile.reset(widget.current);
  }, [round]);

  useEffect(() => {
    if (!turnstileSiteKey) return;
    let gone = false;
    loadTurnstile()
      .then((t) => {
        if (gone || !box.current) return;
        widget.current = t.render(box.current, {
          sitekey: turnstileSiteKey,
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(null),
          'error-callback': () => onToken(null),
          appearance: 'interaction-only',
        });
      })
      .catch(() => onToken(null));
    return () => {
      gone = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!turnstileSiteKey) return null;
  return <div ref={box} data-testid="turnstile" style={{ display: 'flex', justifyContent: 'center' }} />;
}
