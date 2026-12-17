// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let online = true;
vi.mock('@/lib/use-online', () => ({ useOnline: () => online }));
vi.mock('@/components/motion', () => ({ usePillTransition: () => ({ duration: 0 }) }));
vi.mock('@/modules/onboarding/components/time-zone-sheet', () => ({
  TimeZoneSheet: ({ open, onPick }: { open: boolean; onPick: (z: string) => void }) =>
    open ? (
      <button type="button" onClick={() => onPick('America/New_York')}>
        pick New York
      </button>
    ) : null,
}));
const toastError = vi.fn();
vi.mock('@/components/ui/sonner', () => ({
  toast: { error: (...a: unknown[]) => toastError(...a) },
}));
const updatePreferences = vi.fn();
vi.mock('../actions', () => ({ updatePreferences: (i: unknown) => updatePreferences(i) }));

const haptics = vi.hoisted(() => ({ supported: true, on: true, setOn: vi.fn() }));
const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/lib/haptics', () => ({
  haptic,
  useHapticsSupported: () => haptics.supported,
  useHapticsEnabled: () => [haptics.on, haptics.setOn],
}));

import { TrainingSection } from './training-section';

const profile = { units: 'kg' as const, timeZone: 'Europe/London', daysPerWeek: 4 };
const HINT = 'Weights are kept in kg; this changes display only';

beforeEach(() => {
  online = true;
  haptics.supported = true;
  haptics.on = true;
  updatePreferences.mockResolvedValue({ ok: true, data: { ...profile, units: 'lb' } });
});
afterEach(() => {
  cleanup();
  haptic.mockReset();
  haptics.setOn.mockReset();
  updatePreferences.mockReset();
  toastError.mockReset();
});

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLButtonElement;

describe('TrainingSection', () => {
  it('shows the saved values', () => {
    render(<TrainingSection profile={profile} />);
    expect(radio('kg').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(HINT)).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('Europe/London')).toBeTruthy();
  });

  it('saves units, says Saving… meanwhile, then the hint is back', async () => {
    let done: (v: unknown) => void = () => undefined;
    updatePreferences.mockReturnValue(new Promise((r) => (done = r)));
    render(<TrainingSection profile={profile} />);
    fireEvent.click(radio('lb'));
    expect(radio('lb').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Saving…')).toBeTruthy();
    expect(updatePreferences).toHaveBeenCalledWith({ units: 'lb' });
    await act(async () => done({ ok: true, data: { ...profile, units: 'lb' } }));
    expect(screen.getByText(HINT)).toBeTruthy();
    expect(radio('lb').getAttribute('aria-checked')).toBe('true');
  });

  it('puts the old units back and offers Retry when the save fails', async () => {
    updatePreferences.mockResolvedValueOnce({ ok: false, error: 'nope' });
    render(<TrainingSection profile={profile} />);
    fireEvent.click(radio('lb'));
    await waitFor(() => {
      expect(toastError).toHaveBeenCalled();
      expect(radio('kg').getAttribute('aria-checked')).toBe('true');
      expect(screen.getByText(HINT)).toBeTruthy();
    });
    const [title, opts] = toastError.mock.calls[0] as [
      string,
      { action: { label: string; onClick: () => void } },
    ];
    expect(title).toBe("Couldn't save units");
    expect(opts.action.label).toBe('Retry');
    updatePreferences.mockResolvedValueOnce({ ok: true, data: { ...profile, units: 'lb' } });
    await act(async () => opts.action.onClick());
    expect(updatePreferences).toHaveBeenLastCalledWith({ units: 'lb' });
    expect(radio('lb').getAttribute('aria-checked')).toBe('true');
  });

  it('steps the days within 1 to 7 and announces the value politely', async () => {
    updatePreferences.mockImplementation(async (i: { daysPerWeek: number }) => ({
      ok: true,
      data: { ...profile, daysPerWeek: i.daysPerWeek },
    }));
    render(<TrainingSection profile={{ ...profile, daysPerWeek: 6 }} />);
    const more = screen.getByRole('button', { name: 'More days' }) as HTMLButtonElement;
    const fewer = screen.getByRole('button', { name: 'Fewer days' }) as HTMLButtonElement;
    expect(screen.getByText('6').getAttribute('aria-live')).toBe('polite');
    fireEvent.click(more);
    expect(screen.getByText('7')).toBeTruthy();
    expect(more.disabled).toBe(true);
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith({ daysPerWeek: 7 }));
    for (let i = 0; i < 6; i++) fireEvent.click(fewer);
    expect(screen.getByText('1')).toBeTruthy();
    expect(fewer.disabled).toBe(true);
    expect(updatePreferences).toHaveBeenLastCalledWith({ daysPerWeek: 1 });
  });

  it('saves a time zone picked in the sheet', async () => {
    updatePreferences.mockResolvedValue({
      ok: true,
      data: { ...profile, timeZone: 'America/New_York' },
    });
    render(<TrainingSection profile={profile} />);
    fireEvent.click(screen.getByRole('button', { name: /Time zone/ }));
    fireEvent.click(screen.getByText('pick New York'));
    expect(screen.getByText('America/New York')).toBeTruthy();
    await waitFor(() =>
      expect(updatePreferences).toHaveBeenCalledWith({ timeZone: 'America/New_York' }),
    );
  });

  it('groups Training (units, days, the plan rows) and Preferences (time zone, Haptics, Theme)', () => {
    render(<TrainingSection profile={profile} plan={<div role="listitem">Split</div>} />);
    const groups = screen.getAllByRole('list');
    expect(groups).toHaveLength(2);
    const texts = (g: HTMLElement) =>
      [...g.querySelectorAll('[role="listitem"]')].map((r) => r.textContent ?? '');
    const [training, prefs] = groups.map(texts);
    expect(training).toHaveLength(3);
    expect(training[0]).toContain('Units');
    expect(training[1]).toContain('Gym days per week');
    expect(training[2]).toBe('Split');
    expect(prefs[0]).toContain('Time zone');
    expect(prefs[1]).toContain('Haptics');
    expect(prefs[2]).toContain('Theme');
    expect(screen.getByText('Training')).toBeTruthy();
    expect(screen.getByText('Preferences')).toBeTruthy();
  });

  it('has a Haptics row that toggles the setting', () => {
    render(<TrainingSection profile={profile} />);
    expect(screen.getByText('Taps and buzzes on important actions')).toBeTruthy();
    const sw = screen.getByRole('switch', { name: 'Haptics' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    expect(haptics.setOn).toHaveBeenCalledWith(false);
    expect(haptic).not.toHaveBeenCalled();
  });

  it('confirms with a tap when Haptics is turned on', () => {
    haptics.on = false;
    render(<TrainingSection profile={profile} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Haptics' }));
    expect(haptics.setOn).toHaveBeenCalledWith(true);
    expect(haptic).toHaveBeenCalledWith('select');
  });

  it('hides the Haptics row when the device cannot', () => {
    haptics.supported = false;
    render(<TrainingSection profile={profile} />);
    expect(screen.queryByRole('switch', { name: 'Haptics' })).toBeNull();
    expect(screen.queryByText('Haptics')).toBeNull();
  });

  it('ticks for units and the days stepper, once per change', () => {
    render(<TrainingSection profile={profile} />);
    fireEvent.click(radio('lb'));
    expect(haptic).toHaveBeenCalledExactlyOnceWith('tick');
    fireEvent.click(radio('lb'));
    expect(haptic).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'More days' }));
    expect(haptic).toHaveBeenCalledTimes(2);
    expect(haptic).toHaveBeenLastCalledWith('tick');
  });

  it('is read-only offline', () => {
    online = false;
    render(<TrainingSection profile={profile} />);
    expect(radio('lb').disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'More days' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Fewer days' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    const zone = screen.getByRole('button', { name: /Time zone/ }) as HTMLButtonElement;
    expect(zone.disabled).toBe(true);
    expect(zone.textContent).toContain('Needs a connection');
    fireEvent.click(radio('lb'));
    expect(updatePreferences).not.toHaveBeenCalled();
  });
});
