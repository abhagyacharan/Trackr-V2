import { cn } from '@/lib/cn';

// A lift's last logged days on a 2a row (screen 2a, _charts.js spark): a 2 px ink line with a
// dot on the newest day, scaled to its own low and high. Our own SVG (components.md "Ours, by
// design"); tokens only. Decorative: the row says the numbers in text.

export const SPARK_W = 72;
export const SPARK_H = 28;

/** The polyline's points in the 72 × 28 box, oldest first; one value sits in the middle. */
export function sparkPoints(
  values: readonly number[],
  w = SPARK_W,
  h = SPARK_H,
): [number, number][] {
  if (values.length === 0) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const y = (v: number) => (hi === lo ? h / 2 : h - 3 - ((h - 6) * (v - lo)) / span);
  if (values.length === 1) return [[w / 2, y(values[0])]];
  return values.map((v, i) => [2 + (i * (w - 4)) / (values.length - 1), y(v)]);
}

export function Sparkline({
  values,
  className,
}: {
  values: readonly number[];
  className?: string;
}) {
  const pts = sparkPoints(values);
  const end = pts[pts.length - 1];
  return (
    <svg
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      aria-hidden="true"
      data-points={pts.length}
      className={cn('block h-[28px] w-[72px] shrink-0', className)}
    >
      {pts.length > 1 ? (
        <polyline
          points={pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-ink"
        />
      ) : null}
      {end ? <circle cx={end[0]} cy={end[1]} r={3} className="fill-ink" /> : null}
    </svg>
  );
}
