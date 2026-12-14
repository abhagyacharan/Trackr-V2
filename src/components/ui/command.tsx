'use client';

import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Check, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog';
import { InputGroup, InputGroupAddon } from './input-group';

// shadcn/ui command (cmdk), restyled for 1d's exercise search: a search well with the icon,
// then rows in the list look. Keyboard: arrows move, Enter picks (cmdk).

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn('flex size-full flex-col gap-2 text-ink', className)}
      {...props}
    />
  );
}

function CommandDialog({
  title = 'Search',
  description = 'Type to search.',
  children,
  className,
  showCloseButton = false,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
}) {
  return (
    <Dialog {...props}>
      <DialogContent className={cn('p-2', className)} showCloseButton={showCloseButton}>
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function CommandInput({
  className,
  end,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & {
  /** Content at the right edge of the well (the clear button). */
  end?: React.ReactNode;
}) {
  return (
    <InputGroup
      data-slot="command-input-wrapper"
      className="has-[[data-slot=command-input]:focus-visible]:outline-3 has-[[data-slot=command-input]:focus-visible]:outline-offset-2 has-[[data-slot=command-input]:focus-visible]:outline-focus"
    >
      <InputGroupAddon>
        <Search aria-hidden="true" size={20} strokeWidth={2} />
      </InputGroupAddon>
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          'h-tap-big w-full min-w-0 flex-1 bg-transparent px-3 text-base text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-45',
          className,
        )}
        {...props}
      />
      {end ? <InputGroupAddon align="inline-end">{end}</InputGroupAddon> : null}
    </InputGroup>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn('max-h-[60dvh] overflow-x-hidden overflow-y-auto outline-none', className)}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn('px-4 py-5 text-sm text-muted', className)}
      {...props}
    />
  );
}

/** A group: its heading in display caps (1d "Today", "Recent"), rows with 2 px gaps under it. */
function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        '[&_[cmdk-group-heading]]:mx-1 [&_[cmdk-group-heading]]:mt-5 [&_[cmdk-group-heading]]:mb-2 [&_[cmdk-group-heading]]:font-display [&_[cmdk-group-heading]]:text-lg [&_[cmdk-group-heading]]:font-extrabold [&_[cmdk-group-heading]]:tracking-[.01em] [&_[cmdk-group-heading]]:uppercase',
        '[&_[cmdk-group-items]]:grid [&_[cmdk-group-items]]:gap-[2px] [&_[cmdk-group-items]]:overflow-hidden [&_[cmdk-group-items]]:rounded-md [&_[cmdk-group-items]]:bg-background',
        className,
      )}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn('h-px bg-hairline', className)}
      {...props}
    />
  );
}

/** A row: the highlighted one (arrow keys, pointer) steps up to the well. */
function CommandItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        'group/command-item relative flex min-h-row cursor-default items-center gap-3 bg-surface px-[14px] py-2 text-base text-ink outline-none select-none',
        'data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-45 data-selected:bg-well',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
        className,
      )}
      {...props}
    >
      {children}
      <Check
        aria-hidden="true"
        className="ml-auto hidden text-good group-data-[checked=true]/command-item:block"
      />
    </CommandPrimitive.Item>
  );
}

function CommandShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn('ml-auto text-xs text-muted', className)}
      {...props}
    />
  );
}

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
