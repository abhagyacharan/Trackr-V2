'use client';

import { ErrorCard } from '@/components/ui/error-card';

export default function DoorError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-[440px] content-center px-6">
      <ErrorCard
        title="Something went wrong"
        message="Check your connection, then try again."
        onRetry={reset}
      />
    </main>
  );
}
