'use client';

import * as React from 'react';
import Link from 'next/link';
import { Dumbbell, GripVertical, LogOut, X as XIcon } from 'lucide-react';
import { ChevronRight, Mail, Plus } from '@/components/icons';
import { LoadedBar } from '@/components/loaded-bar';
import { TrackrMotion } from '@/components/motion';
import { IslandBar } from '@/components/shell/app-shell';
import { TABS, TabNav, type TabKey } from '@/components/shell/tabs';
import { Alert, AlertContent, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { GoogleMark } from '@/components/ui/google-mark';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { AnimatedNumber } from '@/components/ui/number';
import { OfflineNote } from '@/components/ui/offline-note';
import { PasswordField } from '@/components/ui/password-field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioChoice, RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from '@/components/ui/sonner';
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { haptic, hapticsSupported, type HapticKind } from '@/lib/haptics';
import { TextField } from '@/components/ui/text-field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ActivityKit } from './activity-kit';
import { WorkoutKit } from './workout-kit';
import { SettingsKit } from './settings-kit';
import { ProgressKit } from './progress-kit';

const H2 = 'font-display text-lg font-extrabold tracking-[.01em] uppercase';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className={H2}>{title}</h2>
      {children}
    </section>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = React.useState<string | null>(null);
  React.useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.getAttribute('data-theme'));
    read();
    const obs = new MutationObserver(read);
    obs.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return (
    <ToggleGroup
      type="single"
      aria-label="Theme"
      value={theme ?? 'dark'}
      onValueChange={(v) => v && document.documentElement.setAttribute('data-theme', v)}
    >
      <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
      <ToggleGroupItem value="light">Light</ToggleGroupItem>
    </ToggleGroup>
  );
}

const DAYS = [
  { id: 'push', name: 'Push' },
  { id: 'pull', name: 'Pull' },
  { id: 'legs', name: 'Legs' },
  { id: 'rest', name: 'Rest' },
];

export function KitClient() {
  const [loading, setLoading] = React.useState(false);
  const [retries, setRetries] = React.useState(0);
  const [tab, setTab] = React.useState<TabKey>('today');
  const [sheet, setSheet] = React.useState<null | 'sheet' | 'full' | 'popover'>(null);
  const anchor = React.useRef<HTMLButtonElement>(null);
  const [weight, setWeight] = React.useState(100);
  const [days, setDays] = React.useState(DAYS);
  const [unit, setUnit] = React.useState('kg');
  const [on, setOn] = React.useState(true);

  return (
    <TrackrMotion>
      <main className="mx-auto grid max-w-[560px] gap-8 px-4 py-8 pb-[calc(var(--dock)*2)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl leading-[.86] font-black uppercase">Kit</h1>
          <ThemeToggle />
        </div>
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
          <Button variant="act">Reconnect Fitbit</Button>
          <Button variant="link" size="sm" className="justify-self-start">
            Show all 6
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm">Small primary</Button>
            <Button size="sm" variant="secondary">
              Small secondary
            </Button>
            <Button size="icon" variant="secondary" aria-label="Close">
              <XIcon />
            </Button>
            <Button size="icon-lg" variant="secondary" aria-label="Add 2.5 kg">
              <Plus />
            </Button>
          </div>
          <Button pill block>
            Pill, block
          </Button>
          <Button variant="secondary" pill block>
            <GoogleMark />
            Continue with Google
          </Button>
          <Button loading>Saving</Button>
          <Button loading busyStyle="spinner" variant="secondary">
            Syncing
          </Button>
          <Button disabled>Disabled</Button>
          <Button asChild variant="secondary">
            <Link href="/dev/kit/shell">As a link</Link>
          </Button>
          <Button
            loading={loading}
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          >
            Click to load
          </Button>
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner /> Spinner
          </p>
        </Section>

        <Section title="Fields">
          <TextField
            label="Email"
            type="email"
            placeholder="you@example.com"
            hint="We never share it."
          />
          <TextField
            label="Email"
            type="email"
            defaultValue="not-an-email"
            error="That email looks incomplete. Check for a missing @ or domain."
          />
          <PasswordField label="Password" hint="At least 10 characters." />
          <PasswordField
            label="Password"
            defaultValue="short"
            error="Use at least 10 characters."
          />
          <Field orientation="horizontal">
            <div>
              <FieldLabel htmlFor="kit-switch">Per dumbbell</FieldLabel>
              <FieldDescription>Log the weight of one dumbbell.</FieldDescription>
            </div>
            <Switch id="kit-switch" checked={on} onCheckedChange={setOn} />
          </Field>
        </Section>

        <Section title="Haptics">
          <p className="text-sm text-muted">
            Try each kind on the phone (the setting in 4a must be on).
          </p>
          <div className="flex flex-wrap gap-2">
            {(['tick', 'select', 'success', 'pr', 'warning'] as HapticKind[]).map((kind) => (
              <Button key={kind} variant="secondary" onClick={() => haptic(kind)}>
                {kind}
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted" suppressHydrationWarning>
            Supported here: {typeof window === 'undefined' ? '…' : String(hapticsSupported())}
          </p>
        </Section>

        <Section title="Choices">
          <RadioGroup defaultValue="kg" aria-label="Units">
            <RadioChoice value="kg">
              <span className="block font-extrabold">Kilograms</span>
              <span className="block text-sm text-muted">Plates in 1.25, 2.5, 5 kg</span>
            </RadioChoice>
            <RadioChoice value="lb">
              <span className="block font-extrabold">Pounds</span>
              <span className="block text-sm text-muted">Plates in 2.5, 5, 10 lb</span>
            </RadioChoice>
          </RadioGroup>
          <RadioGroup defaultValue="a" aria-label="Plain radios" className="flex gap-6">
            <label className="flex items-center gap-2 text-sm font-bold">
              <RadioGroupItem value="a" /> One
            </label>
            <label className="flex items-center gap-2 text-sm font-bold">
              <RadioGroupItem value="b" /> Two
            </label>
          </RadioGroup>
        </Section>

        <Section title="Segmented, chips, numbers">
          <ToggleGroup
            type="single"
            aria-label="Unit"
            value={unit}
            onValueChange={(v) => v && setUnit(v)}
          >
            <ToggleGroupItem value="kg">kg</ToggleGroupItem>
            <ToggleGroupItem value="lb">lb</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup type="single" aria-label="Range" defaultValue="3m" block>
            <ToggleGroupItem value="1m">1 month</ToggleGroupItem>
            <ToggleGroupItem value="3m">3 months</ToggleGroupItem>
            <ToggleGroupItem value="1y">1 year</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup type="multiple" variant="chip" aria-label="Muscles" defaultValue={['chest']}>
            {['chest', 'back', 'shoulders', 'arms', 'legs', 'core'].map((m) => (
              <ToggleGroupItem key={m} value={m} className="capitalize">
                {m}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup type="single" variant="number" aria-label="Days a week" defaultValue="4">
            {['1', '2', '3', '4', '5', '6', '7'].map((n) => (
              <ToggleGroupItem key={n} value={n}>
                {n}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="flex items-center gap-2 text-sm text-muted">
            <KbdGroup>
              <Kbd>Enter</Kbd>
            </KbdGroup>
            logs the set ·<Kbd>Esc</Kbd> closes
          </p>
        </Section>

        <Section title="Rows (item)">
          <ItemGroup>
            <Item size="row" role="listitem">
              <ItemMedia variant="icon">
                <Dumbbell aria-hidden="true" size={20} />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Bench press</ItemTitle>
                <ItemDescription>Last: 80 × 6, 80 × 5</ItemDescription>
              </ItemContent>
              <ItemActions>
                <span className="font-display text-num-row leading-none font-extrabold text-ink">
                  80 × 6
                </span>
                <ChevronRight />
              </ItemActions>
            </Item>
            <Item asChild role="listitem">
              <button type="button">
                <ItemMedia variant="icon">
                  <LogOut aria-hidden="true" size={20} />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>Sign out</ItemTitle>
                </ItemContent>
              </button>
            </Item>
          </ItemGroup>
        </Section>

        <Section title="Sortable (Dice UI)">
          <Sortable value={days} onValueChange={setDays} getItemValue={(d) => d.id}>
            <SortableContent asChild>
              <ItemGroup>
                {days.map((d) => (
                  <SortableItem key={d.id} value={d.id} asChild>
                    <Item role="listitem">
                      <ItemContent>
                        <ItemTitle>{d.name}</ItemTitle>
                      </ItemContent>
                      <SortableItemHandle aria-label={`Move ${d.name}`}>
                        <GripVertical aria-hidden="true" size={20} />
                      </SortableItemHandle>
                    </Item>
                  </SortableItem>
                ))}
              </ItemGroup>
            </SortableContent>
          </Sortable>
        </Section>

        <Section title="Empty">
          <Empty>
            <EmptyTitle>Set up your split</EmptyTitle>
            <EmptyDescription>Add the days you train, in order.</EmptyDescription>
          </Empty>
          <Empty variant="dashed">
            <EmptyTitle>No habits yet</EmptyTitle>
            <EmptyDescription>
              Creatine, protein, water: tick them off here each day.
            </EmptyDescription>
            <EmptyContent>
              <Button variant="secondary" size="sm">
                <Plus />
                Add a habit
              </Button>
            </EmptyContent>
          </Empty>
        </Section>

        <Section title="Badges">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Chip</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="warning">Waiting to sync</Badge>
            <Badge variant="pr">PR</Badge>
            <Badge variant="tag">Recommended</Badge>
          </div>
        </Section>

        <Section title="Alerts">
          <Banner
            tone="info"
            icon={<Mail />}
            action={{ label: 'Resend', onClick: () => undefined }}
          >
            <p>Confirm your email</p>
            <p>We sent a link to you@example.com.</p>
          </Banner>
          <Banner tone="warning" action={{ label: 'Reconnect', href: '/dev/kit' }}>
            <p>Fitbit needs reconnecting</p>
            <p>Google ends access every 7 days while Trackr is in testing.</p>
          </Banner>
          <Alert tone="bad">
            <XIcon aria-hidden="true" />
            <AlertContent>
              <AlertTitle>Email or password is wrong</AlertTitle>
              <AlertDescription>Check both, or reset your password.</AlertDescription>
            </AlertContent>
          </Alert>
          <ErrorCard title="Couldn't load Today" onRetry={() => setRetries((n) => n + 1)} />
          <p className="text-sm text-muted" aria-live="polite">
            Retries: {retries}
          </p>
          <OfflineNote>Signing in needs the internet. Check your signal and try again.</OfflineNote>
          <OfflineNote variant="bar" />
          <OfflineNote variant="bar" pending={2} />
        </Section>

        <Section title="Skeleton">
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-12 w-[192px]" />
            <Skeleton className="h-16 rounded-md bg-surface" />
            <Skeleton className="h-4 w-[160px]" />
          </div>
        </Section>

        <Section title="Numbers (NumberFlow)">
          <div className="flex items-center gap-4">
            <Button
              size="icon-lg"
              variant="secondary"
              aria-label="Minus 2.5"
              onClick={() => setWeight((w) => Math.max(0, w - 2.5))}
            >
              <span aria-hidden="true" className="text-xl font-bold">
                −
              </span>
            </Button>
            <AnimatedNumber value={weight} className="text-num-dial leading-none" />
            <Button
              size="icon-lg"
              variant="secondary"
              aria-label="Plus 2.5"
              onClick={() => setWeight((w) => w + 2.5)}
            >
              <Plus />
            </Button>
          </div>
        </Section>

        <Section title="Overlays">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setSheet('sheet')}>
              Sheet / dialog
            </Button>
            <Button variant="secondary" onClick={() => setSheet('full')}>
              Full sheet
            </Button>
            <Button ref={anchor} variant="secondary" onClick={() => setSheet('popover')}>
              Sheet / popover
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="secondary">Popover</Button>
              </PopoverTrigger>
              <PopoverContent>
                <p className="p-2 text-sm">A popover on the surface.</p>
              </PopoverContent>
            </Popover>
            <Button
              variant="secondary"
              onClick={() =>
                toast('Set deleted', { action: { label: 'Undo', onClick: () => undefined } })
              }
            >
              Toast with Undo
            </Button>
          </div>
          <ResponsiveSheet
            open={sheet !== null}
            onOpenChange={(o) => !o && setSheet(null)}
            title="Bench press"
            showTitle
            variant={sheet ?? 'sheet'}
            anchorRef={anchor}
          >
            <p className="text-sm text-muted">
              A bottom sheet under 1024 px (drag the handle down to close), a dialog or popover from
              1024 px.
            </p>
            {sheet === 'full' ? (
              <Command className="mt-4">
                <CommandInput placeholder="Search exercises" />
                <CommandList>
                  <CommandEmpty>No exercise by that name.</CommandEmpty>
                  <CommandGroup heading="Recent">
                    {['Bench press', 'Overhead press', 'Incline dumbbell press'].map((n) => (
                      <CommandItem key={n} value={n}>
                        {n}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            ) : null}
            <Button block className="mt-4" onClick={() => setSheet(null)}>
              Done
            </Button>
          </ResponsiveSheet>
        </Section>

        <Section title="Tab island">
          <ToggleGroup
            type="single"
            aria-label="Fake active tab"
            value={tab}
            onValueChange={(v) => v && setTab(v as TabKey)}
            block
          >
            {TABS.map((t) => (
              <ToggleGroupItem key={t.key} value={t.key}>
                {t.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <IslandBar active={tab} label="Main (demo)" />
          <div className="rounded-md bg-surface p-4 light:bg-well">
            <nav aria-label="Main, panel (demo)" className="grid gap-1">
              <TabNav active={tab} layout="panel" />
            </nav>
          </div>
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

        <ProgressKit H2={H2} />
        <ActivityKit H2={H2} />
        <WorkoutKit H2={H2} />
        <SettingsKit H2={H2} />
      </main>
      <Toaster />
    </TrackrMotion>
  );
}
