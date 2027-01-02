// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const contactEmail = vi.fn<() => string | null>();
vi.mock('@/server/env', () => ({ contactEmail: () => contactEmail() }));
const getUser = vi.fn<() => Promise<{ id: string } | null>>();
vi.mock('@/server/auth/session', () => ({ getUser: () => getUser() }));

import LegalLayout from '@/app/(legal)/layout';
import PrivacyPage, { metadata as privacyMeta } from '@/app/(legal)/privacy/page';
import TermsPage, { metadata as termsMeta } from '@/app/(legal)/terms/page';
import { USER_DATA_POLICY_URL } from './privacy-policy';

afterEach(() => {
  cleanup();
  contactEmail.mockReset();
  getUser.mockReset();
});

const text = () => document.body.textContent!.replace(/\s+/g, ' ');

describe('/privacy', () => {
  it('has its title and the Last updated date', () => {
    expect(privacyMeta.title).toBe('Privacy · Trackr');
    contactEmail.mockReturnValue(null);
    render(<PrivacyPage />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Privacy policy');
    expect(text()).toContain('Last updated 2 January 2027');
  });

  it("names the controller and gives Google's Limited Use statement word for word", () => {
    contactEmail.mockReturnValue(null);
    render(<PrivacyPage />);
    const t = text();
    expect(t).toContain('Bhagya Charan Aela runs it and is responsible for your data');
    expect(t).toContain("the Data Fiduciary, in India's data protection law");
    expect(t).toContain(
      "Trackr's use and transfer of information received from Google APIs to any other app will adhere to the Google API Services User Data Policy, including the Limited Use requirements.",
    );
    const policy = screen.getByRole('link', { name: 'Google API Services User Data Policy' });
    expect(policy.getAttribute('href')).toBe(USER_DATA_POLICY_URL);
    expect(USER_DATA_POLICY_URL).toBe(
      'https://developers.google.com/terms/api-services-user-data-policy',
    );
  });

  it('states the facts the spec lists', () => {
    contactEmail.mockReturnValue(null);
    render(<PrivacyPage />);
    const t = text();
    for (const fact of [
      'steps, active minutes, calories and distance for each day',
      'only while Fitbit is connected',
      'your sleep (time asleep, stages, and bed and wake times)',
      'resting heart rate and heart rate variability (HRV)',
      'your heart rate and active calories during the activities you time in Trackr',
      'never reads your heart rate for the rest of the day',
      'Oracle Cloud',
      'kept for 30 days',
      'Resend',
      'no ads',
      'does not sell your data',
      'does not use it to train AI',
      'When you disconnect Fitbit, Trackr deletes all the Fitbit data',
      'export all your data at any time',
      'deletes your account and all your data at once',
      '(access)',
      'Digital Personal Data Protection Act, 2023',
      'have it corrected, completed or updated',
      'have it deleted',
      'take back your consent',
      'name someone to use these rights for you',
      'Data Protection Board of India',
      'such as the UK or the EU',
    ]) {
      expect(t, fact).toContain(fact);
    }
    expect(t).not.toMatch(/UK GDPR|Information Commissioner/);
  });

  it('gives the contact address when there is one', () => {
    contactEmail.mockReturnValue('hello@example.com');
    render(<PrivacyPage />);
    const links = screen.getAllByRole('link', { name: 'hello@example.com' });
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(l.getAttribute('href')).toBe('mailto:hello@example.com');
  });

  it('leaves the contact sentences out when there is none (no placeholder)', () => {
    contactEmail.mockReturnValue(null);
    render(<PrivacyPage />);
    expect(text()).not.toMatch(/email\s*\.|To ask about your data|To use any of these rights/);
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });
});

describe('/terms', () => {
  it('has its title, date and the terms the spec lists', () => {
    expect(termsMeta.title).toBe('Terms · Trackr');
    contactEmail.mockReturnValue(null);
    render(<TermsPage />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Terms');
    const t = text();
    for (const fact of [
      'Last updated 2 January 2027',
      'Bhagya Charan Aela',
      'Trackr is free',
      'as is, with no warranty',
      'not medical advice',
      'One account per person',
      'may end an account that abuses the service',
      'governed by the laws of India',
    ]) {
      expect(t, fact).toContain(fact);
    }
    expect(screen.getByRole('link', { name: 'privacy policy' }).getAttribute('href')).toBe(
      '/privacy',
    );
  });

  it('contact sentence present or absent with contactEmail()', () => {
    contactEmail.mockReturnValue('hello@example.com');
    render(<TermsPage />);
    expect(screen.getByRole('link', { name: 'hello@example.com' })).toBeTruthy();
    cleanup();
    contactEmail.mockReturnValue(null);
    render(<TermsPage />);
    expect(text()).not.toContain('To ask about them');
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });
});

describe('(legal) layout', () => {
  it('signed out: Back goes to 0a', async () => {
    getUser.mockResolvedValue(null);
    render(await LegalLayout({ children: <p>body</p> }));
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/');
    expect(screen.getByText('body')).toBeTruthy();
  });

  it('signed in: Back goes to Settings', async () => {
    getUser.mockResolvedValue({ id: 'u1' });
    render(await LegalLayout({ children: <p>body</p> }));
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/settings');
  });

  it('a failing session lookup still shows the page, as signed out', async () => {
    getUser.mockRejectedValue(new Error('db down'));
    render(await LegalLayout({ children: <p>body</p> }));
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/');
  });
});
