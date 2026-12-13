'use client';

import { ErrorCard } from '@/components/ui/error-card';

export default function AuthError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="my-auto">
      <ErrorCard
        title="Something went wrong"
        message="Check your connection, then try again."
        onRetry={reset}
      />
    </div>
  );
}
