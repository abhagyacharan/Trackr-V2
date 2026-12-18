import { describe, expect, it } from 'vitest';
import { greetingName, onboardingPath } from './path';

const empty = { experience: null, goal: null, daysPerWeek: null };

describe('onboardingPath', () => {
  it('is null when finished', () => {
    expect(onboardingPath({ step: null, profile: empty })).toBeNull();
  });
  it('sends a fresh account to hi', () => {
    expect(onboardingPath({ step: 'about', profile: empty })).toBe('/onboarding/hi');
  });
  it('resumes at the saved step', () => {
    expect(
      onboardingPath({
        step: 'week',
        profile: { experience: 'new', goal: 'fit', daysPerWeek: null },
      }),
    ).toBe('/onboarding/week');
    expect(onboardingPath({ step: 'edit', profile: empty })).toBe('/onboarding/edit');
  });
  it('is not fresh once about has any answer', () => {
    expect(onboardingPath({ step: 'about', profile: { ...empty, experience: 'new' } })).toBe(
      '/onboarding/about',
    );
  });
});

describe('greetingName', () => {
  it('takes the first word', () => {
    expect(greetingName('Priya Nair', 'p@x.com')).toBe('Priya');
  });
  it('is null for empty, no letters, or the email local part', () => {
    expect(greetingName('', 'a@x.com')).toBeNull();
    expect(greetingName(null, 'a@x.com')).toBeNull();
    expect(greetingName('1234', 'a@x.com')).toBeNull();
    expect(greetingName('Priya', 'priya@x.com')).toBeNull();
  });
});
