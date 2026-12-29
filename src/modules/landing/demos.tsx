'use client';

import * as React from 'react';
import { AnimatePresence } from 'motion/react';
import { CloudOff, Volume2, VolumeX } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { haptic } from '@/lib/haptics';
import { HabitTile } from '@/modules/habits/components/habit-tile';
import { Dial } from '@/modules/lifts/components/dial';
import { SetChip } from '@/modules/lifts/components/set-chip';
import { StreakCard } from '@/modules/progress/components/streak-card';
import { stageBus } from './bus';
import * as sound from './stage/sound';
import { BENCH, benchPr, hypnogram, NIGHT_MIN, nightAt } from './story';

/** The nav's sound switch. Off until pressed. */
export function SoundSwitch() {
  const on = React.useSyncExternalStore(sound.onSoundChange, sound.soundOn, () => false);
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      className="snd"
      aria-pressed={on}
      aria-label="Sound"
      title={on ? 'Sound on' : 'Sound off'}
      onClick={() => sound.setSound(!on)}
    >
      <Icon />
    </button>
  );
}

type Logged = { id: number; kg: number; reps: number; pr: boolean; pending: boolean };
const LAST = BENCH.at(-1)!;

/**
 * The log sheet, working: the app's own dials, chips and PR rules on made-up bench history.
 * Nothing is sent anywhere.
 */
export function LogDemo() {
  const [kg, setKg] = React.useState<number | null>(LAST.kg);
  const [reps, setReps] = React.useState<number | null>(LAST.reps);
  const [sets, setSets] = React.useState<Logged[]>([]);
  const [signal, setSignal] = React.useState(true);
  const [took, setTook] = React.useState<number | null>(null);
  const started = React.useRef<number | null>(null);
  const nextId = React.useRef(1);
  const ok = kg != null && reps != null && kg >= 0 && kg <= 500 && reps >= 1 && reps <= 100;
  const touch = () => {
    started.current ??= performance.now();
  };
  const log = () => {
    if (!ok) return;
    touch();
    const pr = benchPr([...sets, { kg, reps }]);
    setTook((performance.now() - started.current!) / 1000);
    started.current = null;
    setSets((s) => [...s.slice(-5), { id: nextId.current++, kg, reps, pr, pending: !signal }]);
    haptic(pr ? 'pr' : 'success');
    if (pr) sound.record();
    else sound.click();
  };
  const last = sets.at(-1);
  const flip = (on: boolean) => {
    setSignal(on);
    if (on) setSets((s) => s.map((x) => ({ ...x, pending: false })));
  };

  return (
    <div className="sheet">
      <div className="sheet-top">
        <div>
          <p className="sheet-name">Bench press</p>
          <p className="sheet-last">
            Last {LAST.kg} × {LAST.reps} · Mon 7 Dec
          </p>
        </div>
        <label className="signal">
          {signal ? null : <CloudOff size={16} />}
          <span>Gym signal</span>
          <Switch checked={signal} onCheckedChange={flip} />
        </label>
      </div>
      <div className="dials">
        <Dial
          label="Weight · kg"
          value={kg}
          onValueChange={(v) => {
            touch();
            sound.click();
            setKg(v);
          }}
          step={2.5}
          min={0}
          max={500}
          decimal
          lessLabel="2.5 kg less"
          moreLabel="2.5 kg more"
        />
        <Dial
          label="Reps"
          value={reps}
          onValueChange={(v) => {
            touch();
            sound.click();
            setReps(v);
          }}
          step={1}
          min={1}
          max={100}
          decimal={false}
          lessLabel="One rep less"
          moreLabel="One rep more"
        />
      </div>
      <p className="sheet-label">Today&apos;s sets</p>
      <div className="chips">
        <AnimatePresence initial={false} mode="popLayout">
          {sets.length === 0 ? (
            <span className="none">
              None yet. Beat {LAST.kg} × {LAST.reps}.
            </span>
          ) : (
            sets.map((s) => (
              <SetChip
                key={s.id}
                text={`${s.kg} × ${s.reps}`}
                pr={s.pr}
                pending={s.pending}
                failed={false}
                editing={false}
                onSelect={() => {
                  setKg(s.kg);
                  setReps(s.reps);
                }}
                onSwipeDelete={() => setSets((all) => all.filter((x) => x.id !== s.id))}
              />
            ))
          )}
        </AnimatePresence>
      </div>
      <Button pill block onClick={log} disabled={!ok}>
        Log set
      </Button>
      <p className="told" role="status">
        {!last || took == null
          ? 'This is the real log sheet. Go on, log one.'
          : last.pr
            ? `PR. You logged it in ${took < 0.95 ? 'under a second' : `${took.toFixed(1)} seconds`}.`
            : last.pending
              ? 'Saved on your phone. It syncs when the signal is back.'
              : `Logged in ${took < 0.95 ? 'under a second' : `${took.toFixed(1)} seconds`}. Add 2.5 kg and see what happens.`}
      </p>
    </div>
  );
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SPLIT = ['Push', 'Pull', 'Legs'];
const TARGET = 4;
const HABITS = ['Creatine', 'Protein 140 g', 'Water 3 L', 'Stretch 10 min'];

/** A week to play with: tap the days you train, the plate fills; the split never skips a day. */
export function WeekDemo() {
  const [days, setDays] = React.useState([true, false, false, true, false, false, false]);
  const [ticked, setTicked] = React.useState([true, false, true, false]);
  const done = days.filter(Boolean).length;
  const met = done >= TARGET;
  const rest = 7 - done;
  let turn = 0;
  const toggle = (d: number) => {
    const next = days.map((v, i) => (i === d ? !v : v));
    setDays(next);
    haptic('select');
    if (next.filter(Boolean).length === TARGET && !days[d]) sound.plate(3);
    else sound.click();
  };
  return (
    <div className="week">
      <div className="week-days" role="group" aria-label="Days you train this week">
        {DAYS.map((name, d) => {
          const on = days[d]!;
          const split = on ? SPLIT[turn++ % SPLIT.length] : null;
          return (
            <button key={name} type="button" aria-pressed={on} onClick={() => toggle(d)}>
              <span>{name.slice(0, 3)}</span> <b>{split ?? 'Rest'}</b>
            </button>
          );
        })}
      </div>
      <div className="week-cards">
        <div>
          <StreakCard
            streak={{
              weeks: met ? 4 : 3,
              target: TARGET,
              last8: [],
              thisWeek: { start: '2026-12-07', done, days, todayIndex: 6 },
            }}
          />
          <p className="told" role="status">
            {met
              ? `${done} days trained, ${rest} at rest. The week counts and the plate is full.`
              : `${TARGET - done} more ${TARGET - done === 1 ? 'day' : 'days'}, whichever you like. Tap to move them.`}
          </p>
        </div>
        <div className="habits" role="group" aria-label="Habits today">
          {HABITS.map((name, i) => (
            <HabitTile
              key={name}
              name={name}
              done={ticked[i]!}
              onToggle={(v) => {
                sound.click();
                setTicked((t) => t.map((x, k) => (k === i ? v : x)));
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Last night, to drag through: the hypnogram and what was happening at that minute. */
export function NightDemo() {
  const [at, setAt] = React.useState(60);
  const now = nightAt(at);
  const wide = hypnogram({ x0: 0, x1: 1000 });
  const id = React.useId();
  return (
    <div className="nightline">
      <p className="now">
        <b>{now.clock}</b>
        <span>{now.stage}</span>
      </p>
      <div className="track">
        <svg viewBox="0 0 1000 230" preserveAspectRatio="none" aria-hidden="true" className="hyp">
          {wide.rows.map((y) => (
            <line key={y} x1="0" x2="1000" y1={y} y2={y} />
          ))}
          <path d={wide.path} pathLength={1} />
        </svg>
        <i
          className="dot"
          aria-hidden="true"
          style={{ left: `${(at / NIGHT_MIN) * 100}%`, top: `${(now.level / 230) * 100}%` }}
        />
        <label className="sr-only" htmlFor={id}>
          Time of night
        </label>
        <input
          id={id}
          type="range"
          min={0}
          max={NIGHT_MIN}
          value={at}
          aria-valuetext={`${now.clock}, ${now.stage}`}
          onChange={(e) => setAt(Number(e.target.value))}
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse' || e.buttons) return;
            const r = e.currentTarget.getBoundingClientRect();
            setAt(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * NIGHT_MIN));
          }}
        />
      </div>
      <p className="ends" aria-hidden="true">
        <span>Asleep 23:18</span>
        <span>Up 06:52</span>
      </p>
    </div>
  );
}

type Judged = 'idle' | 'pulling' | 'good' | 'no';

/** Hold to lift the bar the page has been loading. Space and Enter hold it too. */
export function Lift() {
  const live = React.useSyncExternalStore(
    stageBus.onLift,
    () => stageBus.live,
    () => false,
  );
  const [state, setState] = React.useState<Judged>('idle');
  const lock = React.useRef(false);
  React.useEffect(
    () =>
      stageBus.onLift((e) => {
        if (e === 'break') {
          setState('pulling');
          haptic('success');
        }
        if (e === 'lock') {
          lock.current = true;
          setState('good');
          haptic('pr');
          sound.record();
        }
        if (e === 'fail' && !lock.current) setState('no');
        if (e === 'land') {
          haptic('warning');
          sound.floorDrop();
        }
      }),
    [],
  );
  const start = () => {
    lock.current = false;
    setState((s) => (s === 'good' ? s : 'idle'));
    stageBus.hold(true);
    haptic('tick');
  };
  const stop = () => stageBus.hold(false);
  const isHold = (e: React.KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  return (
    <div className={`lift-ui ${state}`}>
      <div className="judges" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="call">
        {live ? (
          <button
            type="button"
            className="btn btn-primary btn-big hold"
            onPointerDown={(e) => {
              if (e.button) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              start();
            }}
            onPointerUp={stop}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (!isHold(e)) return;
              e.preventDefault();
              if (e.repeat) return;
              // reached by Tab the button can be in view while the bar is not
              e.currentTarget.closest('section')?.scrollIntoView({ behavior: 'smooth' });
              start();
            }}
            onKeyUp={(e) => {
              if (isHold(e)) stop();
            }}
            onBlur={stop}
          >
            {state === 'good' ? 'Lift it again' : 'Hold to lift'}
          </button>
        ) : null}
        <p role="status">
          {state === 'good' ? (
            <>
              Good lift. <a href="#join">Now log it.</a>
            </>
          ) : state === 'no' ? (
            'You let go. Hold it all the way up.'
          ) : state === 'pulling' ? (
            'Keep holding.'
          ) : live ? (
            'Press and don’t let go until it locks out.'
          ) : (
            <a href="#join">Log your first lift.</a>
          )}
        </p>
      </div>
    </div>
  );
}
