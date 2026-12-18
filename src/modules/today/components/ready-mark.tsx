import { cn } from '@/lib/cn';

// The Ready to train mark (1a card, 1g sheet; _app.js readyMark): three steps, the word's level
// of them filled in plate blue, in a well-coloured box.

/**
 * The three steps (_app.js readyMark): `level` of them filled in plate blue, the rest outlined.
 * Decorative: the word next to it says the same.
 */
export function ReadyMark({ level, size = 28 }: { level: 0 | 1 | 2 | 3; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      data-level={level}
      className="block"
    >
      {[0, 1, 2].map((i) => {
        const h = 8 + i * 7;
        const x = 2 + i * 9;
        const y = 26 - h;
        return i < level ? (
          <rect key={i} data-on="" x={x} y={y} width={6} height={h} rx={2} className="fill-act" />
        ) : (
          <rect
            key={i}
            x={x + 0.75}
            y={y + 0.75}
            width={4.5}
            height={h - 1.5}
            rx={1.5}
            fill="none"
            strokeWidth={1.5}
            className="stroke-hairline"
          />
        );
      })}
    </svg>
  );
}

/** The mark's well-coloured box (the prototypes' .rmark-box). */
export function MarkBox({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'grid size-tap flex-none place-items-center self-start rounded-md bg-well',
        className,
      )}
    >
      {children}
    </span>
  );
}
