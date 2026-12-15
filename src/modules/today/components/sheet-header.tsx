'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

/**
 * The header of a sheet's content (the prototypes' .sh-head): a 20 px title, an optional line
 * under it, and a ghost button at the right (Done, Cancel, Close). On desktop the dialog has
 * its own close button in that corner, so the action hides there unless `keepOnDesktop`.
 */
export function SheetHeader({
  title,
  children,
  action,
  onAction,
  keepOnDesktop = false,
  className,
}: {
  title: React.ReactNode;
  /** The line under the title (text, or chips). */
  children?: React.ReactNode;
  action?: string;
  onAction?: () => void;
  keepOnDesktop?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-start gap-2 lg:pr-[40px]', className)}>
      <div className="min-w-0 flex-1">
        <h2 className="font-body text-num-chip leading-[1.2] font-extrabold [overflow-wrap:anywhere]">
          {title}
        </h2>
        {children ? (
          <div className="mt-[2px] flex flex-wrap items-center gap-2 text-sm text-muted">
            {children}
          </div>
        ) : null}
      </div>
      {action ? (
        <Button
          variant="ghost"
          size="sm"
          className={cn('-mt-[6px] text-base', !keepOnDesktop && 'lg:hidden')}
          onClick={onAction}
        >
          {action}
        </Button>
      ) : null}
    </div>
  );
}
