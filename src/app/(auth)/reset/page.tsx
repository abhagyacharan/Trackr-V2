import type { Metadata } from 'next';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { ResetLinkExpired } from '@/modules/auth/components/link-expired';
import { ResetForm } from '@/modules/auth/components/reset-form';
import { one, type SearchParams } from '@/modules/auth/search-params';

export const metadata: Metadata = { title: 'Choose a new password · Trackr' };

/** 0f New password: from the reset email (`?token=`), or `?error=` when Better Auth refused the link. */
export default async function ResetPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = one(params.token);
  if (!token || one(params.error)) return <ResetLinkExpired />;
  return (
    <FadeIn className={FADE_COLUMN}>
      <ResetForm token={token} />
    </FadeIn>
  );
}
