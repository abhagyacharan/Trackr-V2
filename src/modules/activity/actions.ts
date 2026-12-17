'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { guarded } from '@/server/actions/guarded';
import { disconnect } from '@/server/google/sync';

// 4g Disconnect (specs m3-activity §2, m6-sleep-heart §1): revoke the grant at Google (best
// effort), then delete the connection and every activity_day and health_day row of the
// signed-in user in one transaction.

const DisconnectInput = z.object({});

export const disconnectGoogle = guarded(DisconnectInput, async ({ userId }) => {
  await disconnect(userId);
  revalidatePath('/today');
  revalidatePath('/activity');
  revalidatePath('/settings');
  revalidatePath('/settings/google');
  return {};
});
