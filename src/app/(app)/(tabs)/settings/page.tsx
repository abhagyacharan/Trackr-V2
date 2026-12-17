import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeftRight } from 'lucide-react';
import { ChevronRight, CircleCheck } from '@/components/icons';
import { TabRootPage } from '@/components/shell/tab-root-page';
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Dumbbell } from '@/modules/today/components/icons';
import { ConnectionRow } from '@/modules/settings/google/connection-row';
import { SignOutButton } from '@/modules/settings/sign-out-button';
import { requireUser } from '@/server/auth/session';
import { getGoogleConnection } from '@/server/data/activity';
import { getExerciseList } from '@/server/data/exercises';
import { getHabits } from '@/server/data/habits';
import { getProfile } from '@/server/data/profile';
import { getSplitEditor } from '@/server/data/split';

export const metadata: Metadata = { title: 'Settings · Trackr' };

export default async function SettingsPage() {
  const user = await requireUser('/settings');
  const [{ days }, habits, exercises, connection, profile] = await Promise.all([
    getSplitEditor(user.id),
    getHabits(user.id),
    getExerciseList(user.id),
    getGoogleConnection(user.id),
    getProfile(user.id),
  ]);
  const exerciseCount = exercises.filter((e) => !e.archived).length;
  return (
    <TabRootPage title="Settings">
      <div className="lg:max-w-[680px]">
        <p className="mx-1 mt-6 mb-2 text-sm font-bold text-muted">Your plan</p>
        <ItemGroup>
          <div role="listitem">
            <Item asChild>
              <Link href="/settings/split">
                <ItemMedia variant="icon">
                  <ArrowLeftRight aria-hidden="true" size={20} />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>Split</ItemTitle>
                </ItemContent>
                <span className="text-sm font-semibold text-muted">
                  {days.length} {days.length === 1 ? 'day' : 'days'}
                </span>
                <ChevronRight aria-hidden="true" className="text-muted" />
              </Link>
            </Item>
          </div>
          <div role="listitem">
            <Item asChild>
              <Link href="/settings/habits">
                <ItemMedia variant="icon">
                  <CircleCheck aria-hidden="true" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>Habits</ItemTitle>
                </ItemContent>
                <span className="text-sm font-semibold text-muted">
                  {habits.active.length} active
                </span>
                <ChevronRight aria-hidden="true" className="text-muted" />
              </Link>
            </Item>
          </div>
          <div role="listitem">
            <Item asChild>
              <Link href="/settings/exercises">
                <ItemMedia variant="icon">
                  <Dumbbell aria-hidden="true" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>Exercises</ItemTitle>
                </ItemContent>
                <span className="text-sm font-semibold text-muted">{exerciseCount}</span>
                <ChevronRight aria-hidden="true" className="text-muted" />
              </Link>
            </Item>
          </div>
        </ItemGroup>
        <p className="mx-1 mt-6 mb-2 text-sm font-bold text-muted">Connections</p>
        <ItemGroup>
          <div role="listitem">
            <ConnectionRow connection={connection} timeZone={profile.timeZone} />
          </div>
        </ItemGroup>
        <div className="mt-6">
          <SignOutButton />
        </div>
      </div>
    </TabRootPage>
  );
}
