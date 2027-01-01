'use client';

import * as React from 'react';
import { AnimatePresence } from 'motion/react';
import { ArrowLeft, ChevronRight } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { haptic } from '@/lib/haptics';
import { HabitTile } from '@/modules/habits/components/habit-tile';
import { Dial } from '@/modules/lifts/components/dial';
import { SetChip } from '@/modules/lifts/components/set-chip';
import { StreakCard } from '@/modules/progress/components/streak-card';
import { Read } from './read';
import {
  hypnogram,
  NIGHT_MIN,
  nightAt,
  prToday,
  setsCsv,
  SPLIT_DAYS,
  type DemoDay,
  type DemoLift,
} from './story';

type Logged = { id: number; kg: number; reps: number; pending: boolean };
type Lift = { day: DemoDay; i: number };
const DAY_NAMES = Object.keys(SPLIT_DAYS) as DemoDay[];
const keyOf = (l: Lift) => `${l.day}-${l.i}`;
const liftOf = (l: Lift): DemoLift => SPLIT_DAYS[l.day][l.i]!;

/** What the words beside the sheet say, by what the sheet is showing. */
const SAYS = {
  pick: [
    'Pick the day. Pick the lift.',
    'Push, pull or legs: your split knows what is next, and every lift shows what you did last time.',
    'Go on, choose one. These are the app’s own controls, on made-up lifts.',
  ],
  log: [
    'Two taps. Back to the bar.',
    'Weight and reps fill in from last time. Beat it or repeat it, tap Log set, put the phone down.',
  ],
  logged: [
    'Logged. Now rest.',
    'The numbers stay put for your next set. Add 2.5 kg and see what happens.',
  ],
  pr: [
    'You beat it. It noticed.',
    'That is more than you have ever done, so the set turned red: a personal record. You only logged it.',
  ],
  offline: [
    'No signal? Keep lifting.',
    'Sets save on your phone and sync when you are back. Switch the signal on and watch the cloud go.',
  ],
} as const;
type Say = keyof typeof SAYS;

/** The card: when what is in it gets taller or shorter, it grows or shrinks to fit, not at once. */
function Sheet({ children }: { children: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null);
  const inner = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const ro = new ResizeObserver(() => {
      box.current!.style.height = `${inner.current!.offsetHeight}px`;
    });
    ro.observe(inner.current!);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="sheet" ref={box}>
      <div className="sheet-in" ref={inner}>
        {children}
      </div>
    </div>
  );
}

/**
 * Logging, working: pick a day of the split, pick a lift, log it. The app's own dials, chips and PR
 * rules on made-up history; nothing is sent anywhere. The words beside it follow along.
 */
export function LogSection() {
  const [day, setDay] = React.useState<DemoDay>('Push');
  const [open, setOpen] = React.useState<Lift | null>(null);
  const [kg, setKg] = React.useState<number | null>(null);
  const [reps, setReps] = React.useState<number | null>(null);
  const [all, setAll] = React.useState<Record<string, Logged[]>>({});
  const [signal, setSignal] = React.useState(true);
  const [touched, setTouched] = React.useState(false);
  const nextId = React.useRef(1);
  const back = React.useRef<HTMLButtonElement>(null);
  const rows = React.useRef<(HTMLButtonElement | null)[]>([]);
  const focusRow = React.useRef<number | null>(null);

  const key = open ? keyOf(open) : '';
  const lift = open ? liftOf(open) : null;
  const sets = all[key] ?? [];
  const last = sets.at(-1);
  const record = lift ? prToday(lift.past, sets) : -1;
  const before = lift?.past.at(-1);
  const ok = kg != null && reps != null && kg >= 0 && kg <= 500 && reps >= 1 && reps <= 100;
  const say: Say = !signal
    ? 'offline'
    : !open
      ? 'pick'
      : !last
        ? 'log'
        : record === sets.length - 1
          ? 'pr'
          : 'logged';

  // the control that was pressed is gone: keep the keyboard where the eyes are
  React.useEffect(() => {
    if (open) back.current?.focus({ preventScroll: true });
    else if (focusRow.current != null) {
      rows.current[focusRow.current]?.focus({ preventScroll: true });
      focusRow.current = null;
    }
  }, [open]);

  const choose = (i: number) => {
    const next = { day, i };
    const from = all[keyOf(next)]?.at(-1) ?? liftOf(next).past.at(-1)!;
    setTouched(true);
    setKg(from.kg);
    setReps(from.reps);
    setOpen(next);
    haptic('select');
  };
  const leave = () => {
    focusRow.current = open!.i;
    setOpen(null);
  };
  const put = (next: Logged[]) => setAll((a) => ({ ...a, [key]: next }));
  const log = () => {
    if (!ok || !lift) return;
    const next = [...sets, { id: nextId.current++, kg, reps, pending: !signal }];
    put(next);
    haptic(prToday(lift.past, next) === next.length - 1 ? 'pr' : 'success');
  };
  const flip = (on: boolean) => {
    setTouched(true);
    setSignal(on);
    if (on)
      setAll((a) =>
        Object.fromEntries(
          Object.entries(a).map(([k, v]) => [k, v.map((x) => ({ ...x, pending: false }))]),
        ),
      );
  };

  return (
    <div className="wrap two">
      <div className="says-now" data-touched={touched || undefined}>
        {(Object.keys(SAYS) as Say[]).map((k) => {
          const [head, ...body] = SAYS[k];
          const first = k === 'pick';
          return (
            <div key={k} data-on={k === say || undefined}>
              <Read as="h2" className="disp" swap={!first}>
                {head}
              </Read>
              {body.map((b) => (
                <Read key={b} className="copy" swap={!first}>
                  {b}
                </Read>
              ))}
            </div>
          );
        })}
      </div>
      <div className="try">
        <Sheet>
          {lift && before ? (
            <div className="page in" key={key}>
              <div className="sheet-top">
                <Button
                  ref={back}
                  variant="ghost"
                  size="icon"
                  aria-label={`Back to ${open!.day}`}
                  onClick={leave}
                >
                  <ArrowLeft />
                </Button>
                <div>
                  <p className="sheet-name">{lift.name}</p>
                  <p className="sheet-last">
                    Last {before.kg} × {before.reps} · Mon 7 Dec{lift.each ? ' · kg each' : ''}
                  </p>
                </div>
              </div>
              <div className="dials">
                <Dial
                  label={lift.each ? 'Weight · kg each' : 'Weight · kg'}
                  value={kg}
                  onValueChange={setKg}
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
                  onValueChange={setReps}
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
                    <span className="none">No sets yet.</span>
                  ) : (
                    sets.map((s, i) => (
                      <SetChip
                        key={s.id}
                        text={`${s.kg} × ${s.reps}`}
                        pr={i === record}
                        pending={s.pending}
                        failed={false}
                        editing={false}
                        onSelect={() => {
                          setKg(s.kg);
                          setReps(s.reps);
                        }}
                        onSwipeDelete={() => put(sets.filter((x) => x.id !== s.id))}
                      />
                    ))
                  )}
                </AnimatePresence>
              </div>
              <Button size="pill" block onClick={log} disabled={!ok}>
                Log set
              </Button>
            </div>
          ) : (
            <div className="page" data-back={touched || undefined}>
              <ToggleGroup
                type="single"
                block
                aria-label="Day of the split"
                value={day}
                onValueChange={(v) => {
                  if (!v) return;
                  setDay(v as DemoDay);
                }}
              >
                {DAY_NAMES.map((d) => (
                  <ToggleGroupItem key={d} value={d}>
                    {d}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <ul className="lifts" key={day}>
                {SPLIT_DAYS[day].map((l: DemoLift, i) => {
                  const done = all[keyOf({ day, i })] ?? [];
                  const was = l.past.at(-1)!;
                  const best = prToday(l.past, done);
                  const top = done[best] ?? done.at(-1);
                  return (
                    <li key={l.name}>
                      <button
                        type="button"
                        ref={(el) => {
                          rows.current[i] = el;
                        }}
                        onClick={() => choose(i)}
                      >
                        <span>
                          <b>{l.name}</b>
                          <small>
                            {done.length
                              ? `${done.length} ${done.length === 1 ? 'set' : 'sets'} today`
                              : `Last ${was.kg} × ${was.reps}${l.each ? ' · kg each' : ''}`}
                          </small>
                        </span>
                        {top ? (
                          <span className={best >= 0 ? 'best pr' : 'best'}>
                            {top.kg} × {top.reps}
                            {best >= 0 ? <i>PR</i> : null}
                          </span>
                        ) : (
                          <ChevronRight />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Sheet>
        <label className="signal">
          <span>{signal ? 'Gym signal on' : 'Gym signal off'}</span>
          <Switch checked={signal} onCheckedChange={flip} aria-label="Gym signal" />
        </label>
        <p className="sr-only" role="status">
          {last && open ? `${SAYS[say][0]} ${last.kg} × ${last.reps}` : ''}
        </p>
      </div>
    </div>
  );
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The split in turn; the two rest days are where the maker's own fall. */
const SPLIT = ['Push', 'Pull', 'Legs', 'Upper', 'Lower'];
const WEEK = [true, true, true, false, true, true, false];
const TARGET = 5;
const HABITS = ['Creatine', 'Protein 140 g', 'Water 3 L', 'Stretch 10 min'];

/**
 * A week to play with. It fills in day by day the first time it is on screen, and the plate with
 * it; then tap the days you train. The split never skips a day. `children`: the words beside it.
 */
export function WeekDemo({ children }: { children: React.ReactNode }) {
  const [days, setDays] = React.useState(WEEK);
  const [ticked, setTicked] = React.useState([true, false, true, false]);
  const row = React.useRef<HTMLDivElement>(null);
  const stop = React.useRef(() => {});
  React.useEffect(() => {
    const el = row.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // already on screen (a link straight here): leave the week as it is
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    let timer = 0;
    const play = (n: number) => {
      setDays(WEEK.map((v, d) => v && d < n));
      if (n < WEEK.length) timer = window.setTimeout(() => play(n + 1), 240);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e!.isIntersecting) return;
        io.disconnect();
        play(1);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    setDays(WEEK.map(() => false));
    stop.current = () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
    return () => stop.current();
  }, []);

  const done = days.filter(Boolean).length;
  const met = done >= TARGET;
  const left = TARGET - done;
  let turn = 0;
  const toggle = (d: number) => {
    stop.current();
    setDays((now) => now.map((v, i) => (i === d ? !v : v)));
    haptic('select');
  };
  return (
    <div className="week">
      <div className="week-words">{children}</div>
      <div className="week-cards">
        <StreakCard
          streak={{
            weeks: met ? 4 : 3,
            target: TARGET,
            last8: [],
            thisWeek: { start: '2026-12-07', done, days, todayIndex: 6 },
          }}
        />
        <div className="habits" role="group" aria-label="Habits today">
          {HABITS.map((name, i) => (
            <HabitTile
              key={name}
              name={name}
              done={ticked[i]!}
              onToggle={(v) => {
                setTicked((t) => t.map((x, k) => (k === i ? v : x)));
              }}
            />
          ))}
        </div>
        <p className="told">
          {met
            ? `${done} days trained, ${7 - done} at rest. The week counts and the plate is full.`
            : `${left} more ${left === 1 ? 'day' : 'days'} to fill the plate, whichever you like.`}
        </p>
      </div>
      <div className="week-days" role="group" aria-label="Days you train this week" ref={row}>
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

const FILES = {
  CSV: ['sets.csv', setsCsv({ date: '2026-12-13', kg: 65, reps: 5 })],
  JSON: [
    'trackr.json',
    `"sets": [
  { "date": "2026-12-07", "reps": 5, "weightKg": 62.5 },
  { "date": "2026-12-13", "reps": 5, "weightKg": 65 }
]`,
  ],
} as const;
type Format = keyof typeof FILES;

/** Take it with you: the two files the export gives, a few lines of each. */
export function ExportDemo() {
  const [as, setAs] = React.useState<Format>('CSV');
  const [name, text] = FILES[as];
  return (
    <div className="file">
      <div className="file-top">
        <b>{name}</b>
        <ToggleGroup
          type="single"
          aria-label="Export format"
          value={as}
          onValueChange={(v) => v && setAs(v as Format)}
        >
          {(Object.keys(FILES) as Format[]).map((f) => (
            <ToggleGroupItem key={f} value={f}>
              {f}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <pre key={as} tabIndex={0} aria-label={`A few lines of ${name}`}>
        {text.split('\n').map((line, i) => (
          <span key={i} style={{ '--i': i } as React.CSSProperties}>
            {line}
          </span>
        ))}
      </pre>
    </div>
  );
}

const STEPS = [62, 88, 45, 74, 100, 38, 81];

/** Unplug Fitbit: the synced days go with the link. */
export function UnplugDemo() {
  const [linked, setLinked] = React.useState(true);
  return (
    <div className="unplug">
      <div className="bars" data-linked={linked} aria-hidden="true">
        {STEPS.map((h, i) => (
          <i key={i} style={{ '--h': `${h}%`, '--i': i } as React.CSSProperties} />
        ))}
      </div>
      <div className="act">
        <button type="button" className="btn btn-on" onClick={() => setLinked((v) => !v)}>
          {linked ? 'Disconnect' : 'Connect again'}
        </button>
        <p role="status">{linked ? '7 synced days' : 'Every synced day, deleted.'}</p>
      </div>
    </div>
  );
}

const KEPT = ['Every set', 'Every habit', 'Every Fitbit day', 'Your account'];

/** Leave clean: what deleting the account takes with it. */
export function LeaveDemo() {
  const [gone, setGone] = React.useState(false);
  return (
    <div className="leave">
      <ul data-gone={gone}>
        {KEPT.map((k, i) => (
          <li key={k} style={{ '--i': i } as React.CSSProperties}>
            <span>{k}</span>
          </li>
        ))}
      </ul>
      <div className="act">
        <button type="button" className="btn btn-on" onClick={() => setGone((v) => !v)}>
          {gone ? 'Put it back' : 'Delete everything'}
        </button>
        <p role="status">{gone ? 'Gone. Backups go within 30 days.' : 'Only a demo. Try it.'}</p>
      </div>
    </div>
  );
}
