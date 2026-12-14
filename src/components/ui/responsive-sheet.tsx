'use client';

import * as React from 'react';
import { useIsDesktop } from '@/components/use-media-query';
import { cn } from '@/lib/cn';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';
import { Popover, PopoverAnchor, PopoverContent } from './popover';
import { Sheet, type SheetProps } from './sheet';

export type ResponsiveSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The accessible name (the sheet's, dialog's or popover's title). */
  title: string;
  /**
   * `sheet` (default): a bottom sheet on the phone, a 480 px dialog on desktop.
   * `full`: a full-height sheet on the phone, a 560 px dialog on desktop (1d).
   * `popover`: a bottom sheet on the phone, a popover by `anchorRef` on desktop (1c).
   */
  variant?: 'sheet' | 'full' | 'popover';
  children: React.ReactNode;
  /** Show the title as a visible heading (default: screen readers only; the content has its own header). */
  showTitle?: boolean;
  description?: string;
  /** `popover` only: the element the desktop popover points at (falls back to a dialog). */
  anchorRef?: React.RefObject<HTMLElement | null>;
  /** Phone only: snap heights for the sheet (Base UI Drawer). */
  snapPoints?: SheetProps['snapPoints'];
  snapPoint?: SheetProps['snapPoint'];
  onSnapPointChange?: SheetProps['onSnapPointChange'];
  className?: string;
};

/**
 * One overlay, three shapes: a Base UI Drawer bottom sheet under 1024 px (grab handle, drag down to
 * dismiss), a shadcn Dialog from 1024 px, or a shadcn Popover for the `popover` variant on desktop.
 * The same children render in each. Nothing renders until the width is known (after hydration).
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  variant = 'sheet',
  children,
  showTitle = false,
  description,
  anchorRef,
  snapPoints,
  snapPoint,
  onSnapPointChange,
  className,
}: ResponsiveSheetProps) {
  const desktop = useIsDesktop();
  if (desktop === null) return null;

  if (!desktop) {
    return (
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        showTitle={showTitle}
        description={description}
        size={variant === 'full' ? 'full' : 'sheet'}
        snapPoints={snapPoints}
        snapPoint={snapPoint}
        onSnapPointChange={onSnapPointChange}
        className={className}
      >
        {children}
      </Sheet>
    );
  }

  if (variant === 'popover' && anchorRef) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverAnchor virtualRef={anchorRef as React.RefObject<HTMLElement>} />
        <PopoverContent aria-label={title} className={className}>
          {showTitle ? <p className="px-2 pt-2 text-base font-extrabold">{title}</p> : null}
          {description ? <p className="px-2 text-sm text-muted">{description}</p> : null}
          {children}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(variant === 'full' && 'w-[560px]', 'overflow-y-auto', className)}
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <DialogTitle className={showTitle ? undefined : 'sr-only'}>{title}</DialogTitle>
        {description ? <DialogDescription>{description}</DialogDescription> : null}
        {children}
      </DialogContent>
    </Dialog>
  );
}
