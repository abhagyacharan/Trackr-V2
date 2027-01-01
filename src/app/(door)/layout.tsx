import { TimeZoneCookie } from '@/modules/auth/components/time-zone-cookie';

/** Sign up and sign in: each page brings its own half of colour (modules/auth/components/door.tsx). */
export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TimeZoneCookie />
      {children}
    </>
  );
}
