import Link from 'next/link';
import { Activity, ChevronRight } from '@/components/icons';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { cn } from '@/lib/cn';
import type { GoogleConnectionDto } from '@/modules/activity/types';
import { connectionKind, formatClock, formatWhen } from './connection-view';

/**
 * The 4a "Connections" row: Connected · Synced 18:20 / Reconnect · Access ended Fri 11 Dec /
 * Sync failed / Not connected. The status is words; colour only backs it up.
 */
export function ConnectionRow({
  connection,
  timeZone,
}: {
  connection: Pick<GoogleConnectionDto, 'status' | 'lastError' | 'lastSyncedAt' | 'accessEndsAt'>;
  timeZone: string;
}) {
  const kind = connectionKind(connection);
  const [label, tone, sub] = {
    connected: [
      'Connected',
      'text-good',
      connection.lastSyncedAt
        ? `Synced ${formatClock(connection.lastSyncedAt, timeZone)}`
        : 'Not synced yet',
    ],
    expired: [
      'Reconnect',
      'text-warning',
      connection.accessEndsAt
        ? `Access ended ${formatWhen(connection.accessEndsAt, timeZone)}`
        : 'Access ended',
    ],
    failed: ['Sync failed', 'text-bad', 'Open to try again'],
    none: ['Not connected', 'text-muted', null],
  }[kind];
  return (
    <Item asChild>
      <Link href="/settings/google">
        <ItemMedia variant="icon">
          <Activity aria-hidden="true" />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Google and Fitbit</ItemTitle>
          {sub ? <ItemDescription>{sub}</ItemDescription> : null}
        </ItemContent>
        <span className={cn('text-sm font-semibold', tone)}>{label}</span>
        <ChevronRight aria-hidden="true" className="text-muted" />
      </Link>
    </Item>
  );
}
