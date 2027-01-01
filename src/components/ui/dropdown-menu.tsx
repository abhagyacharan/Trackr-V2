'use client';

import * as React from 'react';
import { Check } from 'lucide-react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/cn';
import { FOCUS } from './styles';

// shadcn/ui dropdown-menu (Radix), restyled to the prototypes' .popover with .row items: 220 px on
// the surface, 44 px rows. Keyboard, Esc and a tap outside are Radix's. With `scrim` the page behind
// it (tab bar included) dims and blurs, as the metric menu on 3a (the maker, 2027-01-01).

function DropdownMenu(props: React.ComponentProps<typeof MenuPrimitive.Root>) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger(props: React.ComponentProps<typeof MenuPrimitive.Trigger>) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
  className,
  align = 'start',
  sideOffset = 4,
  scrim = false,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Content> & { scrim?: boolean }) {
  return (
    <MenuPrimitive.Portal>
      <div data-slot="dropdown-menu-layer">
        {scrim && (
          <div
            aria-hidden="true"
            data-slot="dropdown-menu-scrim"
            className="fixed inset-0 z-[var(--z-sheet)] animate-fade-in bg-scrim backdrop-blur-[6px]"
          />
        )}
        <MenuPrimitive.Content
          data-slot="dropdown-menu-content"
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          className={cn(
            'relative z-[var(--z-sheet)] w-[220px] origin-(--radix-dropdown-menu-content-transform-origin) rounded-md bg-surface p-2 text-ink outline-none',
            'shadow-[inset_0_0_0_1px_var(--hairline),var(--shadow-float)]',
            'data-open:animate-pop-in', // closes at once, with its scrim
            className,
          )}
          {...props}
        />
      </div>
    </MenuPrimitive.Portal>
  );
}

const ITEM = cn(
  'flex min-h-tap w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-base font-bold text-ink select-none',
  'data-highlighted:bg-well data-disabled:pointer-events-none data-disabled:text-muted [&_svg]:shrink-0',
  FOCUS,
);

function DropdownMenuItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Item>) {
  return (
    <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn(ITEM, className)} {...props} />
  );
}

function DropdownMenuRadioGroup(props: React.ComponentProps<typeof MenuPrimitive.RadioGroup>) {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

/** One choice of several; the chosen one has a tick at the end. */
function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.RadioItem>) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(ITEM, className)}
      {...props}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <MenuPrimitive.ItemIndicator>
        <Check aria-hidden="true" size={20} className="text-act" />
      </MenuPrimitive.ItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
};
