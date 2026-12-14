import type { Metadata } from 'next';
import { ResetLinkExpired } from '@/modules/auth/components/link-expired';
import { ResetForm } from '@/modules/auth/components/reset-form';
import { one, type SearchParams } from '@/modules/auth/search-params';

export const metadata: Metadata = { title: 'Choose a new password · Trackr' };

/** 0f New password: from the reset email (`?token=`), or `?error=` when Better Auth refused the link. */
export default async function ResetPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const token = one(params.token);
  if (!token || one(params.error)) return <ResetLinkExpired />;
  return <ResetForm token={token} />;
}
