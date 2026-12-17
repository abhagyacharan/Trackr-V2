'use client';

import * as React from 'react';
import { Check } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { useIsDesktop } from '@/components/use-media-query';
import { Copy, Share, SquarePlus } from './icons';
import { INSTALL_HINT_KEY, installPlatform, type InstallPlatform } from './install-platform';
import { SheetHeader } from './sheet-header';

type InstallKind = InstallPlatform | 'manual';

type PromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

// The browser offers its install prompt once, often before React has mounted: keep it here.
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    for (const fn of listeners) fn();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    for (const fn of listeners) fn();
  });
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

function standalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function seen(): boolean {
  try {
    return window.localStorage.getItem(INSTALL_HINT_KEY) !== null;
  } catch {
    return true; // storage off: never nag
  }
}

/**
 * 1f Install hint, once: on the first Today visit with a split (the end of onboarding), on a
 * phone, when Trackr is not installed. Android gets the browser's own prompt, iPhone Safari
 * the Share → Add to Home Screen steps, other iPhone browsers a copy-link hint. Closing it in
 * any way remembers it (localStorage), so it never comes back by itself.
 */
export function InstallHint({
  enabled,
  forceOpen = false,
  onForceClose,
}: {
  enabled: boolean;
  /** 4a "Install app": open the hint on demand, on any width, whether or not it was seen. */
  forceOpen?: boolean;
  onForceClose?: () => void;
}) {
  const desktop = useIsDesktop();
  const hasPrompt = React.useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  );
  const [closed, setClosed] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const platform: InstallPlatform | null =
    !forceOpen && enabled && desktop === false && !closed && !seen() && !standalone()
      ? installPlatform({
          userAgent: navigator.userAgent,
          standalone: false,
          desktop: false,
          maxTouchPoints: navigator.maxTouchPoints ?? 0,
          hasPrompt,
        })
      : null;

  const [shown, setShown] = React.useState<InstallPlatform | null>(null);
  if (platform && shown === null) setShown(platform);

  const close = () => {
    if (forceOpen) return onForceClose?.();
    try {
      window.localStorage.setItem(INSTALL_HINT_KEY, new Date().toISOString());
    } catch {
      // storage off: it simply may show again
    }
    setClosed(true);
  };

  async function install() {
    const e = deferred;
    if (!e) return close();
    deferred = null;
    try {
      await e.prompt();
      await e.userChoice;
    } finally {
      close();
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/today`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  // On demand (4a): the steps for this browser, or the generic words when it has none.
  const forced: InstallKind | null = forceOpen
    ? (installPlatform({
        userAgent: navigator.userAgent,
        standalone: false,
        desktop: false,
        maxTouchPoints: navigator.maxTouchPoints ?? 0,
        hasPrompt,
      }) ?? 'manual')
    : null;
  const kind: InstallKind | null = forceOpen ? forced : shown;
  return (
    <ResponsiveSheet
      open={kind !== null && (forceOpen || !closed)}
      onOpenChange={(o) => (o ? undefined : close())}
      title="Install Trackr"
    >
      {kind === 'android' ? (
        <>
          <SheetHeader title="Put Trackr on your home screen">
            <p>It opens like an app, starts faster and works when the gym has no signal.</p>
          </SheetHeader>
          <div className="mt-6 grid gap-2">
            <Button size="pill" block onClick={install}>
              Install
            </Button>
            <Button variant="ghost" block onClick={close}>
              Not now
            </Button>
          </div>
        </>
      ) : kind === 'iphone' ? (
        <>
          <SheetHeader title="Put Trackr on your home screen">
            <p>It opens like an app and works when the gym has no signal.</p>
          </SheetHeader>
          <ol className="mt-5 grid gap-3">
            <Step n={1}>
              Tap <Inline icon={<Share />} /> Share in Safari&apos;s toolbar
            </Step>
            <Step n={2}>
              Choose <Inline icon={<SquarePlus />} /> Add to Home Screen
            </Step>
            <Step n={3}>Tap Add</Step>
          </ol>
          <div className="mt-6 grid gap-2">
            <Button size="pill" block onClick={close}>
              Got it
            </Button>
            <Button variant="ghost" block onClick={close}>
              Not now
            </Button>
          </div>
        </>
      ) : kind === 'other' ? (
        <>
          <SheetHeader title="Open Trackr in Safari to install it">
            <p>
              On iPhone only Safari can add Trackr to the home screen. Copy the link, then paste it
              into Safari.
            </p>
          </SheetHeader>
          <div className="mt-6 grid gap-2">
            <Button variant="secondary" size="pill" block onClick={copy}>
              {copied ? (
                <>
                  <Check className="text-good" />
                  Link copied
                </>
              ) : (
                <>
                  <Copy />
                  Copy link
                </>
              )}
            </Button>
            <Button variant="ghost" block onClick={close}>
              {copied ? 'Done' : 'Not now'}
            </Button>
          </div>
        </>
      ) : kind === 'manual' ? (
        <>
          <SheetHeader title="Put Trackr on your home screen">
            <p>
              Open your browser&apos;s menu and choose Install app or Add to Home Screen. It opens
              like an app and works when the gym has no signal.
            </p>
          </SheetHeader>
          <div className="mt-6 grid gap-2">
            <Button size="pill" block onClick={close}>
              Got it
            </Button>
          </div>
        </>
      ) : null}
    </ResponsiveSheet>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-base font-semibold">
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-well font-display text-num-chip font-extrabold"
      >
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

function Inline({ icon }: { icon: React.ReactNode }) {
  return <span className="inline-flex align-[-4px] text-act">{icon}</span>;
}
