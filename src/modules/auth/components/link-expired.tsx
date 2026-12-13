import Link from 'next/link';
import { Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alt, AuthFoot, AuthHeading, AuthTop, BigIcon, Lede } from './chrome';

/** 0f "Expired or used": no form, only a way to ask for a new link. */
export function ResetLinkExpired() {
  return (
    <>
      <AuthTop />
      <BigIcon>
        <Clock aria-hidden="true" strokeWidth={2} />
      </BigIcon>
      <AuthHeading>This link has expired</AuthHeading>
      <Lede>Reset links work once, for 1 hour. Ask for a new one and use the newest email.</Lede>
      <AuthFoot>
        <Button asChild pill className="w-full">
          <Link href="/forgot">Send a new link</Link>
        </Button>
        <Alt>
          <Link href="/signin">Back to sign in</Link>
        </Alt>
      </AuthFoot>
    </>
  );
}
