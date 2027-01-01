import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/server/auth/session', () => ({ requireUser: async () => ({ id: 'user-b' }) }));
vi.mock('@/server/data/profile', () => ({
  getProfile: async () => ({ timeZone: 'Europe/London' }),
}));
const getWorkoutSummary = vi.fn<(userId: string, id: string) => Promise<unknown>>();
vi.mock('@/server/data/workouts', () => ({
  getWorkoutSummary: (userId: string, id: string) => getWorkoutSummary(userId, id),
}));
vi.mock('@/modules/workouts/components/running-screen', () => ({ WorkoutScreen: () => null }));

import WorkoutPage from './page';

const open = (workoutId: string) => WorkoutPage({ params: Promise.resolve({ workoutId }) });

beforeEach(() => getWorkoutSummary.mockReset());

describe('/activity/[workoutId]', () => {
  it('asks for the signed-in user’s own and answers anything else with the 404', async () => {
    getWorkoutSummary.mockResolvedValue(null); // missing, malformed or user A's: all the same
    await expect(open('workout-of-user-a')).rejects.toMatchObject({
      digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
    });
    expect(getWorkoutSummary).toHaveBeenCalledWith('user-b', 'workout-of-user-a');
  });

  it('puts nothing of the workout in the page', async () => {
    getWorkoutSummary.mockResolvedValue({ workout: { title: 'Push' }, heart: { avg: 120 } });
    const el = (await open('w1')) as React.ReactElement<object>;
    expect(Object.keys(el.props).sort()).toEqual(['initialDate', 'timeZone']);
  });

  it('the shared page for offline is for no workout', async () => {
    await open('summary');
    expect(getWorkoutSummary).not.toHaveBeenCalled();
  });

  it('has no loading.tsx of its own, which would send a 200 before the 404', () => {
    const dir = join(process.cwd(), 'src/app/(app)/(tabs)/activity/[workoutId]');
    expect(readdirSync(dir)).not.toContain('loading.tsx');
  });
});
