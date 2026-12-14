import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Tailwind is reset to token utilities only (src/app/globals.css). Tell tailwind-merge about
// those names so `text-sm` and `text-ink` do not swallow each other and `bg-surface` beats `bg-well`.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        'background',
        'surface',
        'well',
        'ink',
        'muted',
        'hairline',
        'fleck',
        'scrim',
        'bore',
        'accent',
        'accent-ink',
        'on-accent',
        'accent-edge',
        'pr',
        'pr-fill',
        'on-pr',
        'act',
        'act-fill',
        'on-act',
        'good',
        'on-good',
        'warning',
        'bad',
        'focus',
      ],
      text: [
        'xs',
        'sm',
        'base',
        'lg',
        'xl',
        '2xl',
        '3xl',
        'head-desk',
        'head-auth',
        'num-row',
        'num-dial',
        'num-chip',
        'tab',
        'day-letter',
        'chart',
      ],
      spacing: ['tap', 'tap-big', 'row', 'dock'],
      radius: ['sm', 'md', 'lg', 'full'],
      shadow: ['float'],
      font: ['display', 'body'],
    },
    classGroups: {
      duration: [{ duration: ['fast', 'base', 'slow'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
