import { cn } from '@/lib/cn';

/**
 * The logo's small-size cut (docs/design/logo/trackr): the streak's bar with a red and a blue plate
 * and this week's plate three-quarters full. Decorative: the word "Trackr" always sits beside it.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 36 248 184" aria-hidden="true" className={cn('block shrink-0', className)}>
      <rect x={4} y={119} width={248} height={18} rx={9} className="fill-muted" />
      <rect x={20} y={36} width={56} height={184} rx={14} className="fill-pr-fill" />
      <rect x={86} y={36} width={56} height={184} rx={14} className="fill-act-fill" />
      <rect
        x={157.5}
        y={41.5}
        width={45}
        height={173}
        rx={8.5}
        fill="none"
        strokeWidth={11}
        className="stroke-accent"
      />
      <path
        d="M152 82H208V206A14 14 0 0 1 194 220H166A14 14 0 0 1 152 206Z"
        className="fill-accent"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 font-display text-xl leading-none font-black tracking-[.01em] uppercase',
        className,
      )}
    >
      <LogoMark className="h-[22px] w-auto" />
      Trackr
    </div>
  );
}
