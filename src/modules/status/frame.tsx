import * as React from 'react';
import { cn } from '@/lib/cn';

// The rubber floor: faint flecks behind content (the same two gradients as the app shell).
const RUBBER: React.CSSProperties = {
  backgroundColor: 'var(--background)',
  backgroundImage:
    'radial-gradient(var(--fleck) 1px, transparent 1.4px), radial-gradient(var(--fleck) 1px, transparent 1.4px)',
  backgroundSize: '13px 13px, 19px 19px',
  backgroundPosition: '0 0, 7px 9px',
};

/**
 * The signed-out look of 0a, for pages outside the (auth) group: 9a (not found, server error)
 * and the legal pages. Phone: a full-height column with the page's foot pushed down. Desktop
 * (1024 px and up): one centred column, 440 px (`auth`, as (auth)/layout.tsx) or 560 px for
 * reading (`read`, the prototypes' wide centred column).
 */
export function SignedOutFrame({
  width = 'auth',
  children,
}: {
  width?: 'auth' | 'read';
  children: React.ReactNode;
}) {
  return (
    <main
      style={RUBBER}
      className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] lg:items-center lg:justify-center lg:py-12"
    >
      <div
        className={cn(
          'flex flex-1 flex-col px-6 pb-8 lg:flex-none lg:px-0 lg:pb-0',
          width === 'read' ? 'lg:w-[560px]' : 'lg:w-[440px]',
        )}
      >
        {children}
      </div>
    </main>
  );
}
