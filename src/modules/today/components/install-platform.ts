// 1f Install hint: which version of the hint a browser gets (flows/01-today-log.md, screen 1f).
// Pure, so the rules are tested without a browser.

export type InstallPlatform = 'android' | 'iphone' | 'other';

/** localStorage key: set once the hint was shown and closed, so it never comes back. */
export const INSTALL_HINT_KEY = 'trackr:install-hint';

const IOS = /iPhone|iPad|iPod/;
// Browsers on iOS that are not Safari (they cannot add to the home screen).
const IOS_OTHER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV/;

/**
 * - Installed already (display-mode standalone, or Safari's navigator.standalone), or a
 *   desktop width: no hint.
 * - iPhone Safari: the Share → Add to Home Screen steps. Another iPhone browser: copy the link
 *   into Safari.
 * - Elsewhere, only when the browser offered its own prompt (beforeinstallprompt): Install.
 */
export function installPlatform(input: {
  userAgent: string;
  standalone: boolean;
  desktop: boolean;
  /** iPadOS reports a Mac; a touch screen tells them apart. */
  maxTouchPoints: number;
  hasPrompt: boolean;
}): InstallPlatform | null {
  if (input.standalone || input.desktop) return null;
  const ua = input.userAgent;
  const ios = IOS.test(ua) || (/Macintosh/.test(ua) && input.maxTouchPoints > 1);
  if (ios) return IOS_OTHER.test(ua) ? 'other' : 'iphone';
  return input.hasPrompt ? 'android' : null;
}
