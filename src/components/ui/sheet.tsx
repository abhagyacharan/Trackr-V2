'use client';

import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import { cn } from '@/lib/cn';

// Base UI Drawer, styled to the prototypes' .sheet: the surface, radius lg on top, a grab handle,
// over the scrim; slides up (base 200 ms, ease-out) and follows the finger; a swipe down dismisses.
// Phones only: ResponsiveSheet (responsive-sheet.tsx) switches to a dialog from 1024 px.

type SnapPoint = Drawer.Root.SnapPoint;

export type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The accessible name of the sheet. */
  title: string;
  /** Show the title as the sheet's heading (otherwise screen readers only). */
  showTitle?: boolean;
  description?: string;
  /** `sheet`: as tall as its content (up to 92 %). `full`: from 52 px below the top. */
  size?: 'sheet' | 'full';
  /** Heights the sheet snaps to (Base UI: 0..1 = share of the screen, or '148px', '30rem'). */
  snapPoints?: SnapPoint[];
  snapPoint?: SnapPoint | null;
  onSnapPointChange?: (snapPoint: SnapPoint | null) => void;
  className?: string;
  children: React.ReactNode;
};

export function Sheet({
  open,
  onOpenChange,
  title,
  showTitle = false,
  description,
  size = 'sheet',
  snapPoints,
  snapPoint,
  onSnapPointChange,
  className,
  children,
}: SheetProps) {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      swipeDirection="down"
      snapPoints={snapPoints}
      snapPoint={snapPoint}
      onSnapPointChange={onSnapPointChange ? (next) => onSnapPointChange(next) : undefined}
    >
      <Drawer.Portal>
        <Drawer.Backdrop
          data-slot="sheet-backdrop"
          className={cn(
            'fixed inset-0 z-[var(--z-sheet)] min-h-dvh bg-scrim opacity-[calc(1-var(--drawer-swipe-progress,0))]',
            'transition-opacity duration-base ease-out data-ending-style:opacity-0 data-starting-style:opacity-0',
            'data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*var(--duration-base))] data-swiping:duration-0',
          )}
        />
        <Drawer.Viewport
          data-slot="sheet-viewport"
          className="fixed inset-0 z-[var(--z-sheet)] flex touch-none items-end justify-center [--bleed:var(--space-12)]"
        >
          <Drawer.Popup
            data-slot="sheet"
            data-size={size}
            className={cn(
              'relative flex min-h-0 w-full touch-none flex-col bg-surface text-ink outline-none',
              'rounded-t-lg pt-[10px]',
              size === 'full' ? 'h-[calc(100dvh-var(--space-12)-var(--space-1))]' : 'max-h-[92dvh]',
              // follow the finger and the snap point; slide in and out from below
              '[transform:translateY(calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]',
              'transition-transform duration-base ease-out data-swiping:duration-0 data-swiping:select-none',
              'data-ending-style:[transform:translateY(calc(100%+2px))] data-starting-style:[transform:translateY(calc(100%+2px))]',
              'data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*var(--duration-base))]',
              // the surface continues below the screen edge, so an overshoot shows no gap
              'after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[var(--bleed)] after:bg-surface',
              className,
            )}
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-[5px] w-[40px] shrink-0 rounded-full bg-hairline"
            />
            <Drawer.Title
              className={cn(
                showTitle
                  ? 'shrink-0 px-[18px] pb-3 text-xl leading-[1.2] font-extrabold [overflow-wrap:anywhere]'
                  : 'sr-only',
              )}
            >
              {title}
            </Drawer.Title>
            {description ? (
              <Drawer.Description className="shrink-0 px-[18px] pb-3 text-sm text-muted">
                {description}
              </Drawer.Description>
            ) : null}
            <Drawer.Content className="min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain px-[18px] pb-[calc(var(--space-8)+env(safe-area-inset-bottom))]">
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export const SheetClose = Drawer.Close;
