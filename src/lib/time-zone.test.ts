import { describe, expect, it } from 'vitest';
import { isTimeZone } from './time-zone';

describe('isTimeZone', () => {
  it.each(['Europe/London', 'Asia/Kolkata', 'America/New_York', 'UTC', 'Etc/GMT+5'])(
    'accepts %s',
    (tz) => {
      expect(isTimeZone(tz)).toBe(true);
    },
  );

  it.each(['', 'Mars/Olympus', 'Europe/Londn', 'not a zone', '../../etc/passwd', 'x'.repeat(65)])(
    'rejects %j',
    (tz) => {
      expect(isTimeZone(tz)).toBe(false);
    },
  );
});
