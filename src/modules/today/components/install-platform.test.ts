import { describe, expect, it } from 'vitest';
import { installPlatform } from './install-platform';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const IPAD =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const base = { standalone: false, desktop: false, maxTouchPoints: 5, hasPrompt: false };

describe('installPlatform', () => {
  it('gives iPhone Safari the steps and other iPhone browsers the copy-link hint', () => {
    expect(installPlatform({ ...base, userAgent: IPHONE_SAFARI })).toBe('iphone');
    expect(installPlatform({ ...base, userAgent: IPHONE_CHROME })).toBe('other');
    expect(installPlatform({ ...base, userAgent: IPAD })).toBe('iphone');
    expect(installPlatform({ ...base, userAgent: IPAD, maxTouchPoints: 0, hasPrompt: false })).toBe(
      null,
    );
  });

  it('uses the browser prompt on Android, and only when it was offered', () => {
    expect(installPlatform({ ...base, userAgent: ANDROID, hasPrompt: true })).toBe('android');
    expect(installPlatform({ ...base, userAgent: ANDROID })).toBeNull();
  });

  it('never shows when installed or on desktop', () => {
    expect(installPlatform({ ...base, userAgent: IPHONE_SAFARI, standalone: true })).toBeNull();
    expect(installPlatform({ ...base, userAgent: IPHONE_SAFARI, desktop: true })).toBeNull();
    expect(
      installPlatform({ ...base, userAgent: ANDROID, hasPrompt: true, desktop: true }),
    ).toBeNull();
  });
});
