'use client';

import * as React from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';

function allZones(current: string): string[] {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    zones = [];
  }
  return zones.includes(current) ? zones : [current, ...zones];
}

/** A searchable list of time zones (0i "Change"): a sheet on the phone, a dialog on desktop. */
export function TimeZoneSheet({
  open,
  onOpenChange,
  value,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onPick: (zone: string) => void;
}) {
  const zones = React.useMemo(() => allZones(value), [value]);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      variant="full"
      title="Time zone"
      description="Your days start and end in this zone."
      showTitle
    >
      <Command
        filter={(v, search) =>
          v.toLowerCase().replace(/_/g, ' ').includes(search.trim().toLowerCase()) ? 1 : 0
        }
      >
        <CommandInput
          placeholder="Search, like London or New York"
          aria-label="Search time zones"
        />
        <CommandList className="mt-1 max-h-none flex-1 lg:max-h-[420px]">
          <CommandEmpty>No time zone by that name.</CommandEmpty>
          <CommandGroup>
            {zones.map((z) => (
              <CommandItem
                key={z}
                value={z}
                data-checked={z === value}
                onSelect={() => {
                  onPick(z);
                  onOpenChange(false);
                }}
              >
                <span className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">
                  {z.replace(/_/g, ' ')}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </ResponsiveSheet>
  );
}
