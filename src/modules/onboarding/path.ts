export type OnboardingPathState = {
  step: 'about' | 'week' | 'split' | 'edit' | null;
  profile: {
    experience: unknown;
    goal: unknown;
    daysPerWeek: number | null;
  };
};

/**
 * Where a signed-in user belongs in onboarding: null when finished, `/onboarding/hi` for a fresh
 * account (nothing of 0h or 0i saved yet), else the saved step. Pure, so it needs no database.
 */
export function onboardingPath(state: OnboardingPathState): string | null {
  if (!state.step) return null;
  const { experience, goal, daysPerWeek } = state.profile;
  if (state.step === 'about' && experience == null && goal == null && daysPerWeek == null) {
    return '/onboarding/hi';
  }
  return `/onboarding/${state.step}`;
}

/**
 * The first word of the account name for "Hi <name>"; null (so "Hi there") when the name is empty,
 * has no letters, or is just the email's local part (email sign-up stores that as the name).
 */
export function greetingName(name: string | null | undefined, email: string): string | null {
  const full = (name ?? '').trim();
  if (!full || !/\p{L}/u.test(full)) return null;
  const local = email.split('@')[0] ?? '';
  if (full.toLowerCase() === local.trim().toLowerCase()) return null;
  return full.split(/\s+/)[0] ?? null;
}
