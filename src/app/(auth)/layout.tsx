import { TimeZoneCookie } from '@/modules/auth/components/time-zone-cookie';

// The rubber floor: faint flecks behind content (the same two gradients as the app shell).
const RUBBER: React.CSSProperties = {
  backgroundColor: 'var(--background)',
  backgroundImage:
    'radial-gradient(var(--fleck) 1px, transparent 1.4px), radial-gradient(var(--fleck) 1px, transparent 1.4px)',
  backgroundSize: '13px 13px, 19px 19px',
  backgroundPosition: '0 0, 7px 9px',
};

/**
 * Phone: a full-height column, the buttons pushed to the lower half by each page's foot.
 * Desktop (1024 px and up): one centred 440 px column.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      style={RUBBER}
      className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] lg:items-center lg:justify-center lg:py-12"
    >
      <TimeZoneCookie />
      <div className="flex flex-1 flex-col px-6 pb-8 lg:w-[440px] lg:flex-none lg:px-0 lg:pb-0">
        {children}
      </div>
    </main>
  );
}
