import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeftRight } from 'lucide-react';
import { ChevronRight, CircleCheck } from '@/components/icons';
import { TabRootPage } from '@/components/shell/tab-root-page';
import { FadeIn } from '@/components/ui/fade-in';
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Dumbbell } from '@/modules/today/components/icons';
import { ConnectionRow } from '@/modules/settings/google/connection-row';
import { AccountCard } from '@/modules/settings/components/account-card';
import { DataAndAccount } from '@/modules/settings/components/data-and-account';
import { AppearanceSection } from '@/modules/settings/components/appearance-section';
import { TrainingSection } from '@/modules/settings/components/training-section';
import { requireUser } from '@/server/auth/session';
import { getGoogleConnection } from '@/server/data/activity';
import { getExerciseList } from '@/server/data/exercises';
import { getHabits } from '@/server/data/habits';
import { getSettings } from '@/server/data/settings';
import { getSplitEditor } from '@/server/data/split';
import pkg from '../../../../../package.json';

export const metadata: Metadata = { title: 'Settings · Trackr' };

export default async function SettingsPage() {
  const user = await requireUser('/settings');
  const [{ days }, habits, exercises, connection, settings] = await Promise.all([
    getSplitEditor(user.id),
    getHabits(user.id),
    getExerciseList(user.id),
    getGoogleConnection(user.id),
    getSettings(user.id),
  ]);
  const exerciseCount = exercises.filter((e) => !e.archived).length;
  const { account, profile, counts } = settings;
  const card = (
    <AccountCard
      email={account.email}
      name={account.name}
      methods={account.methods}
      emailVerified={account.emailVerified}
    />
  );
  const build = process.env.GIT_SHA?.slice(0, 7) || 'dev';
  return (
    <FadeIn>
      <TabRootPage title="Settings" panel={<div className="mt-6">{card}</div>}>
        <div className="lg:max-w-[680px]">
          <div className="mt-4 lg:hidden">{card}</div>
          <TrainingSection profile={profile} />
          <AppearanceSection />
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
          <DataAndAccount
            userId={user.id}
            email={account.email}
            methods={account.methods}
            counts={counts}
          />
          <p className="mt-5 text-center text-xs text-muted">
            Trackr {pkg.version} · {build}
          </p>
        </div>
      </TabRootPage>
    </FadeIn>
  );
}
