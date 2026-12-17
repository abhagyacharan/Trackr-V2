// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HAPTICS_KEY,
  PATTERNS,
  haptic,
  hapticsSupported,
  useHapticsEnabled,
  type HapticKind,
} from './haptics';

const nav = navigator as unknown as Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  delete nav.vibrate;
  delete nav.maxTouchPoints;
  delete (HTMLInputElement.prototype as unknown as Record<string, unknown>).switch;
  document.body.innerHTML = '';
});

describe('haptic (vibrate)', () => {
  const kinds: HapticKind[] = ['tick', 'select', 'success', 'pr', 'warning'];
  it.each(kinds)('%s uses its pattern', (kind) => {
    const vibrate = vi.fn(() => true);
    nav.vibrate = vibrate;
    haptic(kind);
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(PATTERNS[kind]);
  });

  it('has the spec patterns', () => {
    expect(PATTERNS).toEqual({
      tick: 8,
      select: 12,
      success: [12, 60, 18],
      pr: [18, 50, 18, 50, 30],
      warning: 30,
    });
  });

  it('does nothing when off', () => {
    const vibrate = vi.fn(() => true);
    nav.vibrate = vibrate;
    localStorage.setItem(HAPTICS_KEY, 'off');
    haptic('tick');
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('does not throw when vibrate throws or nothing is supported', () => {
    nav.vibrate = () => {
      throw new Error('no');
    };
    expect(() => haptic('pr')).not.toThrow();
    delete nav.vibrate;
    expect(() => haptic('pr')).not.toThrow();
    expect(hapticsSupported()).toBe(false);
  });
});

describe('haptic (iOS switch)', () => {
  it('clicks the hidden switch label, and is supported', () => {
    nav.maxTouchPoints = 5;
    (HTMLInputElement.prototype as unknown as Record<string, unknown>).switch = false;
    expect(hapticsSupported()).toBe(true);
    const click = vi.spyOn(HTMLLabelElement.prototype, 'click');
    haptic('success');
    haptic('tick');
    expect(click).toHaveBeenCalledTimes(2);
    const input = document.querySelector('input[type=checkbox][switch]');
    expect(input).not.toBeNull();
    expect(document.querySelectorAll('label[for]').length).toBe(1);
    click.mockRestore();
  });

  it('is off without touch', () => {
    (HTMLInputElement.prototype as unknown as Record<string, unknown>).switch = false;
    expect(hapticsSupported()).toBe(false);
  });
});

describe('useHapticsEnabled', () => {
  it('is on by default and persists a change, shared between components', () => {
    const a = renderHook(() => useHapticsEnabled());
    const b = renderHook(() => useHapticsEnabled());
    expect(a.result.current[0]).toBe(true);
    act(() => a.result.current[1](false));
    expect(localStorage.getItem(HAPTICS_KEY)).toBe('off');
    expect(a.result.current[0]).toBe(false);
    expect(b.result.current[0]).toBe(false);
    act(() => b.result.current[1](true));
    expect(localStorage.getItem(HAPTICS_KEY)).toBeNull();
    expect(a.result.current[0]).toBe(true);
  });

  it('follows another tab through the storage event', () => {
    const a = renderHook(() => useHapticsEnabled());
    act(() => {
      localStorage.setItem(HAPTICS_KEY, 'off');
      window.dispatchEvent(new StorageEvent('storage', { key: HAPTICS_KEY, newValue: 'off' }));
    });
    expect(a.result.current[0]).toBe(false);
  });
});
