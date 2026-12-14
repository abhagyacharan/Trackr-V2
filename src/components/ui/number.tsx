'use client';

import NumberFlow, { type NumberFlowProps } from '@number-flow/react';
import { DURATION, EASE_OUT_CSS } from '@/components/motion';
import { cn } from '@/lib/cn';

/**
 * An animated number (NumberFlow): set values, totals, the streak. Display type, tabular figures.
 * NumberFlow snaps without animation when the system asks for reduced motion.
 */
export function AnimatedNumber({ className, ...props }: NumberFlowProps) {
  return (
    <NumberFlow
      respectMotionPreference
      transformTiming={{ duration: DURATION.slow * 1000, easing: EASE_OUT_CSS }}
      spinTiming={{ duration: DURATION.slow * 1000, easing: EASE_OUT_CSS }}
      opacityTiming={{ duration: DURATION.fast * 1000, easing: EASE_OUT_CSS }}
      className={cn('font-display font-extrabold tabular-nums', className)}
      {...props}
    />
  );
}
