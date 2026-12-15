import type { Metadata } from 'next';
import { Toaster } from '@/components/ui/sonner';

export const metadata: Metadata = { title: 'Set up · Trackr' };

// The rubber floor: faint flecks behind content (the same two gradients as the app shell).
const RUBBER: React.CSSProperties = {
  backgroundColor: 'var(--background)',
  backgroundImage:
    'radial-gradient(var(--fleck) 1px, transparent 1.4px), radial-gradient(var(--fleck) 1px, transparent 1.4px)',
  backgroundSize: '13px 13px, 19px 19px',
  backgroundPosition: '0 0, 7px 9px',
};

/**
 * Onboarding (0h to 0k) sits beside the (tabs) group, so it has no tab island: a full-height
 * column on the phone, one centred column from 1024 px (each step's frame sets its width).
 */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      style={RUBBER}
      className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] lg:items-center lg:justify-center lg:py-12"
    >
      {children}
      <Toaster />
    </main>
  );
}
