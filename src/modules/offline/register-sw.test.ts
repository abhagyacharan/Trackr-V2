import { describe, expect, it } from 'vitest';
import { SUMMARY_SHELL, workoutIdIn } from './constants';
import { pagesToKeep } from './register-sw';

const ID = '019b0000-0000-7000-8000-00000000000a';

describe('the pages kept for offline', () => {
  it('always holds the training page and the shared summary page', () => {
    expect(pagesToKeep('/progress/x')).toEqual(
      expect.arrayContaining(['/today', '/activity/now', SUMMARY_SHELL, '/progress/x']),
    );
    expect(pagesToKeep('/today').filter((p) => p === '/today')).toHaveLength(1);
  });

  it('leaves out a summary’s own page: the shared one answers for it', () => {
    expect(pagesToKeep(`/activity/${ID}`)).not.toContain(`/activity/${ID}`);
  });
});

describe('workoutIdIn', () => {
  it('reads the id of a summary’s address only', () => {
    expect(workoutIdIn(`/activity/${ID}`)).toBe(ID);
    expect(workoutIdIn(`/activity/${ID.toUpperCase()}`)).toBe(ID);
    for (const path of [
      SUMMARY_SHELL,
      '/activity/now',
      '/activity',
      `/progress/${ID}`,
      `/activity/${ID}/x`,
    ]) {
      expect(workoutIdIn(path)).toBeNull();
    }
  });
});
