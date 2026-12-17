'use client';

import Link from 'next/link';
import { Check } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { haptic } from '@/lib/haptics';
import { formatDay } from '../format-date';
import { exerciseCount } from '../summary';
import type { SplitDayDto } from '../types';
import { Moon, Pencil } from './icons';
import { SheetHeader } from './sheet-header';

/** Where Edit split and Set up your split go (4b, built in wp5). */
export const SPLIT_HREF = '/settings/split';

/**
 * 1c Day switcher: every day of the split in order, with its exercise count and last date;
 * the rotation's next up and the day Today shows are marked. Picking a day changes only today
 * (day.choose). Rest entries are listed for context, not picked. Phone: a sheet; desktop: a
 * popover under Change day.
 */
export function DaySwitcher({
  open,
  onOpenChange,
  anchorRef,
  days,
  shownId,
  nextUpId,
  today,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  days: readonly SplitDayDto[];
  /** The day Today shows now (checked). */
  shownId: string | null;
  /** The rotation's next up ("Next up" chip). */
  nextUpId: string | null;
  today: string;
  onPick: (dayId: string) => void;
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Change day"
      variant="popover"
      anchorRef={anchorRef}
      className="lg:p-4"
    >
      {days.length === 0 ? (
        <>
          <SheetHeader title="No split yet" className="lg:pr-0">
            <p>Add the days you train, in order. Today will show the next one.</p>
          </SheetHeader>
          <Button asChild size="pill" block className="mt-[22px]">
            <Link href={SPLIT_HREF}>Set up your split</Link>
          </Button>
        </>
      ) : (
        <>
          <SheetHeader
            title="Train a different day"
            action="Close"
            onAction={() => onOpenChange(false)}
            className="lg:pr-0"
          >
            <p>Only today changes. Your split stays as it is.</p>
          </SheetHeader>
          <ItemGroup aria-label="Split days" className="mt-[14px]">
            {days.map((d, i) =>
              d.isRest ? (
                <div role="listitem" key={d.id}>
                  <Item>
                    <ItemMedia variant="icon">
                      <Moon />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle className="text-muted">{d.name}</ItemTitle>
                      <ItemDescription>Day {i + 1} · any day off counts</ItemDescription>
                    </ItemContent>
                  </Item>
                </div>
              ) : (
                <div role="listitem" key={d.id}>
                  <Item asChild>
                    <button
                      type="button"
                      aria-current={d.id === shownId ? 'true' : undefined}
                      onClick={() => {
                        haptic('select');
                        onPick(d.id);
                      }}
                    >
                      <ItemMedia
                        variant="icon"
                        className="font-display text-num-chip font-extrabold text-ink"
                      >
                        {i + 1}
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>
                          {d.name}
                          {d.id === nextUpId ? (
                            <Badge className="ml-[6px] min-h-[22px] px-2 align-[1px] text-xs">
                              Next up
                            </Badge>
                          ) : null}
                        </ItemTitle>
                        <ItemDescription>
                          {exerciseCount(d.exerciseIds.length)} ·{' '}
                          {d.lastTrained
                            ? `last ${formatDay(d.lastTrained, 'short', today)}`
                            : 'not trained yet'}
                        </ItemDescription>
                      </ItemContent>
                      {d.id === shownId ? (
                        <span className="text-good">
                          <Check />
                          <span className="sr-only">Today</span>
                        </span>
                      ) : null}
                    </button>
                  </Item>
                </div>
              ),
            )}
          </ItemGroup>
          <Button asChild variant="ghost" block className="mt-2">
            <Link href={SPLIT_HREF}>
              <Pencil />
              Edit split
            </Link>
          </Button>
        </>
      )}
    </ResponsiveSheet>
  );
}
