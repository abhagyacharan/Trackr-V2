'use client';

import { SignedOutFrame } from '@/modules/status/frame';
import { ServerErrorBody } from '@/modules/status/server-error';

/**
 * 9a, server error, for anything the groups' own boundaries ((tabs)/error.tsx, (auth)/error.tsx)
 * do not catch: the app and onboarding layouts, the legal pages, not-found. Try again uses
 * `retry` (refresh the server data, then render again), not `reset`, which only re-renders and
 * would show the same failed server result.
 */
export default function RootError({
  retry,
}: {
  error: unknown;
  reset: () => void;
  retry: () => void;
}) {
  return (
    <SignedOutFrame>
      <title>Something broke · Trackr</title>
      <ServerErrorBody onRetry={retry} />
    </SignedOutFrame>
  );
}
