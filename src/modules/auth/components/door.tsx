import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft } from '@/components/icons';
import './door.css';

/**
 * 0b Sign up and 0d Sign in: a half of plate colour with the line the page is about and one of the
 * app's screens, and the form beside it. On a phone the colour is a band above the form.
 */
export function Door({
  tone,
  says,
  screen,
  children,
}: {
  tone: 'yellow' | 'red';
  says: string;
  /** A picture in public/landing. */
  screen: 'today' | 'lift';
  children: React.ReactNode;
}) {
  return (
    <main className={`door ${tone}`}>
      <div className="door-side">
        <Link href="/" aria-label="Back to the Trackr website" className="door-back">
          <ArrowLeft />
          <span className="door-logo" />
        </Link>
        <p className="door-says">{says}</p>
        <div className="door-phone" aria-hidden="true">
          {(['dark', 'light'] as const).map((t) => (
            <Image
              key={t}
              className={`t-${t}`}
              src={`/landing/${screen}-${t}.webp`}
              alt=""
              width={600}
              height={1298}
              unoptimized
              loading="lazy"
            />
          ))}
        </div>
      </div>
      <div className="door-form">
        <div>{children}</div>
      </div>
    </main>
  );
}
