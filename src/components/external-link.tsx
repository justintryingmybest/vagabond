import { Href, Link } from 'expo-router';
import { openBrowserAsync, WebBrowserPresentationStyle } from 'expo-web-browser';
import { type ComponentProps } from 'react';

import { safeUrl } from '@/lib/safe-url';

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: Href & string };

/** Opens an https link outside the app. Anything that isn't a plain https link is shown as text, not a link. */
export function ExternalLink({ href, ...rest }: Props) {
  const url = safeUrl(href);
  if (!url) return <>{rest.children}</>;
  return (
    <Link
      target="_blank"
      rel="noopener noreferrer"
      {...rest}
      href={url as Href & string}
      onPress={async (event) => {
        if (process.env.EXPO_OS !== 'web') {
          // Prevent the default behavior of linking to the default browser on native.
          event.preventDefault();
          // Open the link in an in-app browser.
          await openBrowserAsync(url, {
            presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
          });
        }
      }}
    />
  );
}
