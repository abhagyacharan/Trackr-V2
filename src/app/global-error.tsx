'use client';

import * as React from 'react';
import './globals.css';
import { bigShoulders, sofiaSans, themeScript } from './fonts';
import { SignedOutFrame } from '@/modules/status/frame';
import { ServerErrorBody } from '@/modules/status/server-error';
import { applyTheme, THEME_KEY } from '@/lib/theme';

/**
 * 9a, server error, when the root layout itself fails. It replaces the root layout, so it brings
 * its own <html> and <body>, the tokens (globals.css), the fonts and the theme: the inline script
 * covers a server render, the effect a render in the browser (an inline script added by React
 * on the client does not run).
 */
export default function GlobalError({
  retry,
}: {
  error: unknown;
  reset: () => void;
  retry: () => void;
}) {
  React.useEffect(() => {
    const m = window.matchMedia('(prefers-color-scheme: light)');
    const set = () => {
      let chosen: string | null = null;
      try {
        chosen = window.localStorage.getItem(THEME_KEY);
      } catch {
        // storage blocked: the system setting decides
      }
      applyTheme(chosen === 'light' || chosen === 'dark' ? chosen : m.matches ? 'light' : 'dark');
    };
    set();
    m.addEventListener('change', set);
    return () => m.removeEventListener('change', set);
  }, []);
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${bigShoulders.variable} ${sofiaSans.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <title>Something broke · Trackr</title>
      </head>
      <body className="bg-background font-body text-base text-ink">
        <SignedOutFrame>
          <ServerErrorBody onRetry={retry} />
        </SignedOutFrame>
      </body>
    </html>
  );
}
