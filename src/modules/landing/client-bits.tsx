'use client';

import * as React from 'react';
import { CircleAlert, CircleCheck } from '@/components/icons';
import { useIsDesktop } from '@/components/use-media-query';
import { installPlatform } from '@/modules/today/components/install-platform';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };

// The browser offers its install prompt once, often before React mounts: keep it here.
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    listeners.forEach((fn) => fn());
  });
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/**
 * The install line in 0a's join card: Chrome and Android get the browser's own prompt, iPhone
 * Safari the Share → Add to Home Screen steps, a desktop the address to open on the phone.
 */
export function LandingInstall({ host }: { host: string }) {
  const desktop = useIsDesktop();
  const hasPrompt = React.useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  );
  const [installed, setInstalled] = React.useState(false);
  const platform =
    desktop === false && typeof navigator !== 'undefined'
      ? installPlatform({
          userAgent: navigator.userAgent,
          standalone: false,
          desktop: false,
          maxTouchPoints: navigator.maxTouchPoints ?? 0,
          hasPrompt,
        })
      : null;

  if (platform === 'iphone')
    return (
      <div className="inst">
        <p>Put it on your home screen. In Safari:</p>
        <ol>
          <li>
            <b>1</b>Tap Share
          </li>
          <li>
            <b>2</b>Tap Add to Home Screen
          </li>
          <li>
            <b>3</b>Tap Add
          </li>
        </ol>
      </div>
    );
  if (platform === 'android' && !installed)
    return (
      <div className="inst">
        <p>It installs like an app. No app store.</p>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ justifySelf: 'start' }}
          onClick={async () => {
            const e = deferred;
            deferred = null;
            if (!e) return;
            await e.prompt();
            await e.userChoice;
            setInstalled(true);
          }}
        >
          Install Trackr
        </button>
      </div>
    );
  // on a phone already: the browser gave no prompt (Trackr is installed, or it offers none)
  if (desktop === false)
    return (
      <div className="inst">
        <p>
          {installed ? (
            <>Installed. Open Trackr from your home screen.</>
          ) : (
            <>
              It installs like an app, no app store: open your browser&apos;s menu and tap{' '}
              <b>Add to Home screen</b>.
            </>
          )}
        </p>
      </div>
    );
  return (
    <div className="inst">
      <p>
        It installs like an app: open <b>{host}</b> on your phone. No app store.
      </p>
    </div>
  );
}

/**
 * A note above the hero's words: a failed Google sign-in (`?error=`) or a deleted account
 * (`?deleted=1`). No connection shows in the join card, beside the buttons it disables.
 */
export function HeroNote({
  error,
  deleted,
}: {
  error: { title: string; detail?: string } | null;
  deleted: boolean;
}) {
  const note = error
    ? { tone: 'bad', title: error.title, detail: error.detail }
    : deleted
      ? {
          tone: 'good',
          title: 'Your account and data are deleted',
          detail: 'A confirmation email is on its way. Backups age out within 30 days.',
        }
      : null;
  if (!note) return null;
  const Icon = note.tone === 'good' ? CircleCheck : CircleAlert;
  return (
    <div className={`note ${note.tone}`} role={note.tone === 'good' ? 'status' : 'alert'}>
      <Icon aria-hidden="true" />
      <div>
        <p>{note.title}</p>
        {note.detail ? <p>{note.detail}</p> : null}
      </div>
    </div>
  );
}
