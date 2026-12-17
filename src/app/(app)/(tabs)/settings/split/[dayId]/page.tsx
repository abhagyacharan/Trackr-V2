import type { Metadata } from 'next';
import { FadeIn } from '@/components/ui/fade-in';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { SplitDayEditor } from '@/modules/split/components/split-day-editor';
import { requireUser } from '@/server/auth/session';
import { getSplitEditor } from '@/server/data/split';

export const metadata: Metadata = { title: 'Split day · Trackr' };

/** 4c Split day. A day that is not the user's answers like one that does not exist (screen 9a). */
export default async function SplitDayPage({ params }: { params: Promise<{ dayId: string }> }) {
  const { dayId } = await params;
  const user = await requireUser(`/settings/split/${dayId}`);
  const split = await getSplitEditor(user.id);
  const day = z.uuid().safeParse(dayId).success ? split.days.find((d) => d.id === dayId) : null;
  if (!day || day.isRest) notFound();
  return (
    <FadeIn>
      <SplitDayEditor initial={split} dayId={day.id} />
    </FadeIn>
  );
}
