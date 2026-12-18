import type { Metadata } from 'next';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { ForgotFlow } from '@/modules/auth/components/forgot-flow';

export const metadata: Metadata = { title: 'Reset your password · Trackr' };

/** 0e Forgot password, then 0c Check your email. */
export default function ForgotPage() {
  return (
    <FadeIn className={FADE_COLUMN}>
      <ForgotFlow />
    </FadeIn>
  );
}
