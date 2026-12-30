/**
 * Cloudflare Turnstile bot check for the iOS app, inside a small web view
 * served as https://tripfork.app (the hostname the site key allows). Renders
 * nothing when no site key is configured. The website uses captcha.web.tsx.
 */
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { siteUrl, turnstileSiteKey } from '@/lib/supabase-config';

/** `round`: change it to get a fresh check (tokens work once). */
export type CaptchaProps = { round: number; onToken: (token: string | null) => void };

const html = (key: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=go" async defer></script>
<style>html,body{margin:0;background:transparent;display:flex;justify-content:center}</style></head>
<body><div id="c"></div><script>
function send(t){window.ReactNativeWebView.postMessage(t||'')}
function go(){turnstile.render('#c',{sitekey:${JSON.stringify(key)},callback:send,'expired-callback':function(){send('')},'error-callback':function(){send('')}})}
</script></body></html>`;

export function Captcha({ round, onToken }: CaptchaProps) {
  if (!turnstileSiteKey) return null;
  return (
    <View style={{ height: 70 }}>
      <WebView
        key={round} // a fresh web view gets a fresh token
        originWhitelist={['https://*']}
        source={{ html: html(turnstileSiteKey), baseUrl: siteUrl }}
        onMessage={(e: WebViewMessageEvent) => onToken(e.nativeEvent.data || null)}
        // Links inside the widget (Cloudflare's privacy page) open nowhere.
        onShouldStartLoadWithRequest={(r) => r.url.startsWith('https://challenges.cloudflare.com') || r.url.startsWith(siteUrl) || r.url === 'about:blank'}
        scrollEnabled={false}
        style={{ backgroundColor: 'transparent' }}
      />
    </View>
  );
}
