'use client';

import * as React from 'react';
import { MotionConfig, useReducedMotion, type Transition } from 'motion/react';

/** --duration-* in tokens.css, in seconds (Motion's unit). motion.test.ts keeps them equal. */
export const DURATION = { fast: 0.12, base: 0.2, slow: 0.32 } as const;
/** --ease-out in tokens.css. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** The same curve for CSS and the Web Animations API. */
export const EASE_OUT_CSS = `cubic-bezier(${EASE_OUT.join(', ')})`;

/** The pill that slides between tabs and segments: base duration, ease-out (DESIGN.md "Motion"). */
export const PILL_TRANSITION: Transition = { duration: DURATION.base, ease: EASE_OUT };

/**
 * Motion's defaults for the app: our base transition, and reduced motion from the system
 * setting ("user": transform and layout animations snap into place).
 */
export function TrackrMotion({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={PILL_TRANSITION}>
      {children}
    </MotionConfig>
  );
}

/** The pill's transition: instant when the person asks for reduced motion. */
export function usePillTransition(): Transition {
  const reduce = useReducedMotion();
  return reduce ? { duration: 0 } : PILL_TRANSITION;
}
