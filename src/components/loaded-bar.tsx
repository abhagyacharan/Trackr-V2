import { cn } from '@/lib/cn';

export type LoadedBarProps = {
  /** Completed weeks in the streak (0 shows the empty bar). */
  weeks: number;
  /** Gym days done this week. */
  done: number;
  /** Gym days planned this week. */
  target: number;
  /** Monday to Sunday: trained or not. */
  days: boolean[];
  /** Index 0..6 of today, shown in ink. */
  today?: number;
  /** `card`: the streak card on Today. `hero`: the picture on the welcome screen (four plates, no caption). */
  variant?: 'card' | 'hero';
  className?: string;
};

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// one plate colour per week, cycling: red, blue, yellow, green (a plate's job is its colour)
const PLATES = ['fill-pr-fill', 'fill-act-fill', 'fill-accent', 'fill-good'];
// The plate bore and the bar's shine: black at 18 %, as in the prototypes (no token for it).
const SHINE = 'rgb(0 0 0 / .18)';

/** The caption's headline: "3-week streak" or, with no streak yet, "Streak starts this week". */
export function streakTitle(weeks: number): string {
  return weeks > 0 ? `${weeks}-week streak` : 'Streak starts this week';
}

/** Screen-reader text: "Streak: 3 weeks. This week 2 of 4 gym days." */
export function streakLabel(weeks: number, done: number, target: number): string {
  const streak =
    weeks > 0 ? `Streak: ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.` : 'No streak yet.';
  return `${streak} This week ${done} of ${target} gym days.`;
}

export function LoadedBar({
  weeks,
  done,
  target,
  days,
  today,
  variant = 'card',
  className,
}: LoadedBarProps) {
  const hero = variant === 'hero';
  const plates = hero ? 4 : Math.min(weeks, 5);
  const fillRatio = hero ? 0.5 : target > 0 ? Math.min(done, target) / target : 0;
  const cy = 32;
  const fillH = 60 * fillRatio;
  const x = 26 + 20 * plates; // where the this-week plate sits
  const plateEls = Array.from({ length: plates }, (_, i) => {
    const px = 26 + 20 * i;
    return (
      <g key={i}>
        <rect x={px} y={2} width={17} height={60} rx={4} className={PLATES[i % 4]} />
        <rect x={px + 6.5} y={8} width={4} height={48} rx={2} fill={SHINE} />
      </g>
    );
  });
  const svg = (
    <svg
      viewBox="0 0 150 64"
      role="img"
      aria-label={
        hero
          ? 'A barbell loaded with four plates, one per week of training'
          : streakLabel(weeks, done, target)
      }
      className={cn('block shrink-0', hero ? 'h-auto w-full max-w-[330px]' : 'h-16 w-[150px]')}
    >
      <rect x={0} y={cy - 3} width={150} height={6} rx={3} className="fill-muted" opacity={0.55} />
      <rect x={14} y={cy - 10} width={8} height={20} rx={2} className="fill-muted" />
      {plateEls}
      <rect
        x={x + 1}
        y={3}
        width={15}
        height={58}
        rx={4}
        fill="none"
        className="stroke-accent"
        strokeWidth={2}
        strokeDasharray="4 3"
      />
      {fillH > 0 ? (
        <rect x={x} y={62 - fillH} width={17} height={fillH} rx={4} className="fill-accent" />
      ) : null}
    </svg>
  );

  if (hero) return <div className={className}>{svg}</div>;

  return (
    <div data-card="" className={cn('rounded-md bg-surface px-[14px] pt-3 pb-[10px]', className)}>
      <div className="flex items-center gap-[14px]">
        {svg}
        <div className="flex flex-1 justify-between" aria-hidden="true">
          {DAY_LETTERS.map((letter, d) => (
            <span
              key={d}
              title={DAY_NAMES[d]}
              className={cn(
                'grid justify-items-center gap-[6px] text-day-letter font-bold text-muted',
                d === today && 'text-ink',
              )}
            >
              <i
                className={cn(
                  'size-3 rounded-full',
                  days[d] ? 'bg-ink' : 'shadow-[inset_0_0_0_1.5px_var(--muted)]',
                )}
              />
              {letter}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-[6px] flex items-baseline justify-between text-sm">
        <b className="font-display text-num-chip font-extrabold">{streakTitle(weeks)}</b>
        <span className="text-muted">
          {done} of {target} this week
        </span>
      </div>
    </div>
  );
}
