import * as React from 'react';
import { Button } from '@/components/ui/button';
import { AuthFoot, AuthHeading, AuthTop, Lede } from '@/modules/auth/components/chrome';

/** The big muted code above the heading (404, 500): decorative, the heading says it in words. */
function StatusCode({ children }: { children: string }) {
  return (
    <p
      aria-hidden="true"
      className="mt-6 font-display text-3xl font-extrabold tracking-[.01em] text-muted tabular-nums"
    >
      {children}
    </p>
  );
}

/** 9a's layout: wordmark, code, heading, lede, then the buttons in the lower half. */
export function StatusPage({
  code,
  title,
  lede,
  children,
}: {
  code: string;
  title: string;
  lede: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <AuthTop />
      <StatusCode>{code}</StatusCode>
      <AuthHeading>{title}</AuthHeading>
      <Lede>{lede}</Lede>
      <AuthFoot>{children}</AuthFoot>
    </>
  );
}

/**
 * 9a, not found. The same page for "not there" and "not yours": nothing on it depends on what
 * was asked for, only on whether the visitor is signed in (Today, or 0a for a visitor).
 */
export function NotFoundBody({ signedIn }: { signedIn: boolean }) {
  return (
    <StatusPage
      code="404"
      title="Nothing here"
      lede="This link doesn't lead anywhere in your Trackr. It may be old, or typed wrong."
    >
      <Button asChild pill className="w-full">
        <a href={signedIn ? '/today' : '/'}>{signedIn ? 'Go to Today' : 'Go to Trackr'}</a>
      </Button>
    </StatusPage>
  );
}
