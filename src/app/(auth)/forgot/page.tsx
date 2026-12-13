import type { Metadata } from 'next';
import { ForgotFlow } from '@/modules/auth/components/forgot-flow';

export const metadata: Metadata = { title: 'Reset your password · Trackr' };

/** 0e Forgot password, then 0c Check your email. */
export default function ForgotPage() {
  return <ForgotFlow />;
}
