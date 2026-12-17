'use client';

import * as React from 'react';
import { Calendar, Globe, Minus, Plus, Vibrate } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ItemGroup } from '@/components/ui/item';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { haptic, useHapticsEnabled, useHapticsSupported } from '@/lib/haptics';
import { useOnline } from '@/lib/use-online';
import { TimeZoneSheet } from '@/modules/onboarding/components/time-zone-sheet';
import { Dumbbell } from '@/modules/today/components/icons';
import type { SettingsDto } from '@/server/data/settings';
import { updatePreferences } from '../actions';
import { SettingsRow } from './settings-row';
import { ThemeRow } from './theme-row';

type Profile = SettingsDto['profile'];
type Patch = { units: Profile['units'] } | { daysPerWeek: number } | { timeZone: string };

const DEFAULT_DAYS = 4;
const NEEDS = 'Needs a connection';

/**
 * 4a Training (units, gym days per week, then the `plan` rows: Split, Habits, Exercises) and
 * Preferences (time zone, Haptics, Theme; groups decided 2026-12-18). Units, days and the time
 * zone are saved in place. The control shows the
 * new value at once; the units hint says "Saving…" meanwhile. A failure puts the old value back
 * and shows a toast with Retry. Offline the controls are disabled (read-only).
 */
export function TrainingSection({
  profile,
  plan,
}: {
  profile: Profile;
  /** The Split, Habits and Exercises rows, last in Training (their counts come from the server). */
  plan?: React.ReactNode;
}) {
  const online = useOnline();
  const hapticsSupported = useHapticsSupported();
  const [hapticsOn, setHapticsOn] = useHapticsEnabled();
  const [units, setUnits] = React.useState(profile.units);
  const [days, setDays] = React.useState(profile.daysPerWeek ?? DEFAULT_DAYS);
  const [zone, setZone] = React.useState(profile.timeZone);
  const [savingUnits, setSavingUnits] = React.useState(false);
  const [pickZone, setPickZone] = React.useState(false);
  // What the server has, to go back to when a save fails.
  const saved = React.useRef<Profile>({ ...profile, daysPerWeek: profile.daysPerWeek });

  async function save(patch: Patch, label: string): Promise<void> {
    const retry = () => {
      apply(patch);
      void save(patch, label);
    };
    if ('units' in patch) setSavingUnits(true);
    try {
      const res = await updatePreferences(patch);
      if (!res.ok) throw new Error(res.error);
      saved.current = res.data;
    } catch {
      // Back to what the server has.
      if ('units' in patch) setUnits(saved.current.units);
      if ('daysPerWeek' in patch) setDays(saved.current.daysPerWeek ?? DEFAULT_DAYS);
      if ('timeZone' in patch) setZone(saved.current.timeZone);
      if ('units' in patch) setSavingUnits(false);
      toast.error(`Couldn't save ${label}`, { action: { label: 'Retry', onClick: retry } });
      return;
    }
    if ('units' in patch) setSavingUnits(false);
  }

  /** Shows the chosen value at once (before the server has answered). */
  function apply(patch: Patch) {
    if ('units' in patch) setUnits(patch.units);
    if ('daysPerWeek' in patch) setDays(patch.daysPerWeek);
    if ('timeZone' in patch) setZone(patch.timeZone);
  }

  function chooseUnits(next: string) {
    if ((next !== 'kg' && next !== 'lb') || next === units) return;
    haptic('tick');
    setUnits(next);
    void save({ units: next }, 'units');
  }

  function stepDays(delta: number) {
    const next = Math.min(7, Math.max(1, days + delta));
    if (next === days) return;
    haptic('tick');
    setDays(next);
    void save({ daysPerWeek: next }, 'gym days');
  }

  function pickZoneValue(next: string) {
    if (next === zone) return;
    setZone(next);
    void save({ timeZone: next }, 'time zone');
  }

  return (
    <>
      <p className="mx-1 mt-6 mb-2 text-sm font-bold text-muted">Training</p>
      <ItemGroup>
        <SettingsRow
          icon={<Dumbbell aria-hidden="true" />}
          title="Units"
          sub={savingUnits ? 'Saving…' : 'Weights are kept in kg; this changes display only'}
        >
          <ToggleGroup
            type="single"
            aria-label="Units"
            value={units}
            onValueChange={chooseUnits}
            disabled={!online}
          >
            <ToggleGroupItem value="kg" className="min-w-[52px]">
              kg
            </ToggleGroupItem>
            <ToggleGroupItem value="lb" className="min-w-[52px]">
              lb
            </ToggleGroupItem>
          </ToggleGroup>
        </SettingsRow>
        <SettingsRow icon={<Calendar />} title="Gym days per week" sub="Your weekly streak target">
          <span className="inline-flex shrink-0 items-center gap-[6px]">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Fewer days"
              disabled={!online || days <= 1}
              onClick={() => stepDays(-1)}
            >
              <Minus />
            </Button>
            <span
              aria-live="polite"
              className="min-w-[28px] text-center font-display text-num-chip font-black"
            >
              {days}
            </span>
            <Button
              variant="secondary"
              size="icon"
              aria-label="More days"
              disabled={!online || days >= 7}
              onClick={() => stepDays(1)}
            >
              <Plus />
            </Button>
          </span>
        </SettingsRow>
        {plan}
      </ItemGroup>
      <p className="mx-1 mt-6 mb-2 text-sm font-bold text-muted">Preferences</p>
      <ItemGroup>
        <SettingsRow
          icon={<Globe />}
          title="Time zone"
          value={zone.replace(/_/g, ' ')}
          sub={online ? undefined : NEEDS}
          onClick={() => setPickZone(true)}
          disabled={!online}
        />
        {hapticsSupported ? (
          <SettingsRow
            icon={<Vibrate aria-hidden="true" />}
            title="Haptics"
            sub="Taps and buzzes on important actions"
          >
            <Switch
              aria-label="Haptics"
              checked={hapticsOn}
              onCheckedChange={(on) => {
                setHapticsOn(on);
                // the confirming tap, when turned on (nothing when turned off)
                if (on) haptic('select');
              }}
            />
          </SettingsRow>
        ) : null}
        <ThemeRow />
      </ItemGroup>
      <TimeZoneSheet
        open={pickZone}
        onOpenChange={setPickZone}
        value={zone}
        onPick={pickZoneValue}
      />
    </>
  );
}
