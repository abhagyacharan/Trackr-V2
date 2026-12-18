// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./hi-sign-out', () => ({ HiSignOut: () => <button>Sign out</button> }));
vi.mock('@/components/shell/wordmark', () => ({ Wordmark: () => <span>Trackr</span> }));

import { Hi } from './hi';

afterEach(cleanup);

describe('Hi (0w)', () => {
  it('greets by first name', () => {
    render(<Hi name="Priya" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hi Priya');
  });

  it('says "Hi there" without a name', () => {
    render(<Hi name={null} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hi there');
  });

  it('links Set up my training to 0h and offers Sign out', () => {
    render(<Hi name="Priya" />);
    expect(screen.getByRole('link', { name: 'Set up my training' }).getAttribute('href')).toBe(
      '/onboarding/about',
    );
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('shrinks the heading for a long name', () => {
    render(<Hi name="Venkatasubramanian" />);
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('text-xl');
  });
});
