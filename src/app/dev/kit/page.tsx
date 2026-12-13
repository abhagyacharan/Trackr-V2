import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Plus } from '@/components/icons';
import { LoadedBar } from '@/components/loaded-bar';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ErrorCard } from '@/components/ui/error-card';
import { Field } from '@/components/ui/field';
import { GoogleMark } from '@/components/ui/google-mark';
import { OfflineNote } from '@/components/ui/offline-note';
import { PasswordField } from '@/components/ui/password-field';
import { Skeleton } from '@/components/ui/skeleton';
import { KitInteractive } from './kit-client';

export const metadata = { title: 'Kit (dev)', robots: { index: false } };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-display text-lg font-extrabold tracking-[.01em] uppercase">{title}</h2>
      {children}
    </section>
  );
}

export default function KitPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main className="mx-auto grid max-w-[480px] gap-8 px-4 py-8">
      <h1 className="font-display text-2xl leading-[.86] font-black uppercase">Kit</h1>
      <Link href="/dev/kit/shell" className="font-bold text-accent-ink underline">
        App shell demo
      </Link>

      <Section title="Buttons">
        <Button>
          <Plus />
          Primary
        </Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button size="sm">Small primary</Button>
        <Button pill className="w-full">
          Pill, full width
        </Button>
        <Button loading>Saving</Button>
        <Button disabled>Disabled</Button>
        <Button asChild variant="secondary">
          <Link href="/dev/kit/shell">As a link</Link>
        </Button>
        <Button variant="secondary" pill className="w-full">
          <GoogleMark />
          Continue with Google
        </Button>
        <KitInteractive />
      </Section>

      <Section title="Fields">
        <Field label="Email" type="email" placeholder="you@example.com" hint="We never share it." />
        <Field
          label="Email"
          type="email"
          defaultValue="not-an-email"
          error="That email looks incomplete. Check for a missing @ or domain."
        />
        <PasswordField label="Password" hint="At least 10 characters." />
        <PasswordField label="Password" defaultValue="short" error="Use at least 10 characters." />
      </Section>

      <Section title="Banner">
        <Banner tone="warning" action={{ label: 'Reconnect', href: '/dev/kit' }}>
          <p>Fitbit needs reconnecting</p>
          <p>Google ends access every 7 days while Trackr is in testing.</p>
        </Banner>
        <Banner tone="info">
          <p>Put Trackr on your home screen</p>
          <p>It opens faster and works offline.</p>
        </Banner>
      </Section>

      <Section title="Error card">
        <ErrorCard title="Couldn't load Today" />
      </Section>

      <Section title="Skeleton">
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="w-48 h-12" />
          <Skeleton className="h-16 rounded-md bg-surface" />
          <Skeleton className="w-40 h-4" />
        </div>
      </Section>

      <Section title="Offline">
        <OfflineNote>Signing in needs the internet. Check your signal and try again.</OfflineNote>
        <OfflineNote variant="bar" />
        <OfflineNote variant="bar" pending={2} />
      </Section>

      <Section title="Loaded bar">
        <LoadedBar weeks={0} done={0} target={4} days={[]} today={6} />
        <LoadedBar
          weeks={3}
          done={2}
          target={4}
          days={[true, false, false, true, false, false, false]}
          today={6}
        />
        <LoadedBar weeks={0} done={0} target={0} days={[]} variant="hero" />
      </Section>
    </main>
  );
}
