'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { CircleAlert, CircleCheck, TriangleAlert } from '@/components/icons';
import { cn } from '@/lib/cn';
import { Spinner } from './spinner';

/**
 * shadcn/ui sonner, restyled to the prototypes' .toast: ink block, background-coloured text,
 * Undo as an underlined text button. Phone: full width above the tab island. Desktop
 * (1024 px up): 380 px at the bottom right, 32 px in.
 * Sonner's own styles are off (`unstyled`), so only our classes and tokens apply.
 */
function Toaster({ className, ...props }: ToasterProps) {
  return (
    <Sonner
      position="bottom-right"
      className={cn(
        'toaster group',
        // the island (64) + its bottom margin (24) + a 16 px gap, over the safe area
        '[--toast-bottom:calc(var(--dock)+var(--space-6)+var(--space-4)+env(safe-area-inset-bottom))] [--toast-side:var(--space-4)]',
        'lg:[--toast-bottom:var(--space-8)] lg:[--toast-side:calc(var(--space-8)+var(--space-2))]',
        className,
      )}
      offset={{ bottom: 'var(--toast-bottom)', right: 'var(--toast-side)' }}
      mobileOffset={{
        bottom: 'var(--toast-bottom)',
        right: 'var(--toast-side)',
        left: 'var(--toast-side)',
      }}
      icons={{
        success: <CircleCheck size={18} className="text-good" />,
        info: <CircleAlert size={18} />,
        warning: <TriangleAlert size={18} className="text-warning" />,
        error: <CircleAlert size={18} className="text-bad" />,
        loading: <Spinner className="size-[18px]" />,
      }}
      style={{ zIndex: 'var(--z-toast)' } as React.CSSProperties}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-center gap-3 rounded-md bg-ink py-1 pr-1 pl-4 min-h-tap-big text-sm font-bold text-background lg:w-[380px]',
          content: 'min-w-0 flex-1 py-2',
          title: 'font-bold',
          description: 'font-medium opacity-80',
          icon: 'shrink-0 [&_svg]:text-current',
          actionButton:
            'min-h-tap shrink-0 rounded-md px-3 font-bold text-background underline underline-offset-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
          cancelButton:
            'min-h-tap shrink-0 rounded-md px-3 font-bold text-background focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
          closeButton: 'text-background',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
export { toast } from 'sonner';
