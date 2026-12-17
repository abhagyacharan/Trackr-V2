'use client';

import * as React from 'react';

/**
 * Haptics (client only). Android and other browsers with `navigator.vibrate` get patterns; an
 * iPhone, which has no vibrate, gets the system tap through a hidden `<input type="checkbox"
 * switch>` whose label is clicked (one kind of tap for every kind; it may not work on newer iOS,
 * so it is progressive enhancement). The setting is per device: localStorage `trackr:haptics`
 * is 'off' or absent (on). Nothing fires during SSR, when off or when unsupported, and nothing
 * here throws. The browser itself drops vibrate calls that are not from a user gesture, so
 * callers fire from the user's own action only.
 */
export type HapticKind = 'tick' | 'select' | 'success' | 'pr' | 'warning';

/** Vibrate patterns in ms (on, off, on, ...). */
export const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  select: 12,
  success: [12, 60, 18],
  pr: [18, 50, 18, 50, 30],
  warning: 30,
};

export const HAPTICS_KEY = 'trackr:haptics';
const CHANGE_EVENT = 'trackr:haptics-change';

/** The setting when storage is blocked (private modes): kept for this page only. */
let memoryEnabled = true;

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(HAPTICS_KEY) !== 'off';
  } catch {
    return memoryEnabled;
  }
}

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** The hidden-switch tap: a touch device that has no vibrate but knows `<input switch>`. */
function canSwitchTap(): boolean {
  if (typeof document === 'undefined' || typeof HTMLInputElement === 'undefined') return false;
  if (typeof navigator === 'undefined' || !(navigator.maxTouchPoints > 0)) return false;
  return 'switch' in HTMLInputElement.prototype;
}

/** True when this device can give a haptic at all. */
export function hapticsSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return canVibrate() || canSwitchTap();
}

let switchLabel: HTMLLabelElement | null = null;

function switchTap(): void {
  if (!switchLabel || !switchLabel.isConnected) {
    const id = 'trackr-haptic-switch';
    const label = document.createElement('label');
    label.setAttribute('for', id);
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText =
      'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.id = id;
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    label.appendChild(input);
    document.body.appendChild(label);
    switchLabel = label;
  }
  switchLabel.click();
}

/** Gives the haptic for `kind`. A no-op when off, unsupported, on the server, or on any error. */
export function haptic(kind: HapticKind): void {
  try {
    if (typeof window === 'undefined' || !readEnabled()) return;
    if (canVibrate()) {
      navigator.vibrate(PATTERNS[kind]);
    } else if (canSwitchTap()) {
      switchTap();
    }
  } catch {
    // haptics are a nicety: never break the action that asked for one
  }
}

function setEnabled(on: boolean): void {
  memoryEnabled = on;
  try {
    if (on) window.localStorage.removeItem(HAPTICS_KEY);
    else window.localStorage.setItem(HAPTICS_KEY, 'off');
  } catch {
    // storage blocked: the change still reaches this page's subscribers below
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === HAPTICS_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** The per-device setting (on unless 'off'), shared across tabs and components. SSR-safe. */
export function useHapticsEnabled(): [enabled: boolean, setEnabled: (on: boolean) => void] {
  const enabled = React.useSyncExternalStore(subscribe, readEnabled, () => true);
  return [enabled, setEnabled];
}

const noop = () => () => undefined;

/** `hapticsSupported()` for rendering: false on the server and first paint, then the real answer. */
export function useHapticsSupported(): boolean {
  return React.useSyncExternalStore(noop, hapticsSupported, () => false);
}
