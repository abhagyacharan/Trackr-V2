import * as React from 'react';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { AuthHeading } from '@/modules/auth/components/chrome';

/** The date both pages show; change it with the text. */
export const LAST_UPDATED = '17 December 2026';

const LINK = cn(
  'rounded-sm font-bold text-ink underline underline-offset-[3px] [overflow-wrap:anywhere]',
  FOCUS,
);

/** A reading page: heading, the "Last updated" line, then sections. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="pb-8">
      <AuthHeading>{title}</AuthHeading>
      <p className="mt-3 text-sm text-muted">Last updated {LAST_UPDATED}</p>
      <div className="mt-6 grid gap-8">{children}</div>
    </article>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-display text-lg font-black tracking-[.005em] uppercase">{title}</h2>
      {children}
    </section>
  );
}

export function P({ children }: { children: React.ReactNode }) {
  return <p className="text-base text-muted [&_b]:font-bold [&_b]:text-ink">{children}</p>;
}

export function List({ children }: { children: React.ReactNode }) {
  return (
    <ul className="grid list-disc gap-2 pl-5 text-base text-muted marker:text-muted [&_b]:font-bold [&_b]:text-ink">
      {children}
    </ul>
  );
}

/** A link inside the text. Outside sites open in the same tab, like any link. */
export function A({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className={LINK}>
      {children}
    </a>
  );
}

/** "Email <address>." sentence, or nothing when no contact address is set (never a placeholder). */
export function Contact({ email, children }: { email: string | null; children: React.ReactNode }) {
  if (!email) return null;
  return (
    <P>
      {children} <A href={`mailto:${email}`}>{email}</A>.
    </P>
  );
}
