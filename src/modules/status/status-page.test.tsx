// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerErrorBody } from './server-error';
import { NotFoundBody } from './status-page';

afterEach(cleanup);

describe('9a not found', () => {
  it('signed in: Nothing here, Go to Today', () => {
    render(<NotFoundBody signedIn />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Nothing here');
    expect(screen.getByText(/doesn't lead anywhere in your Trackr/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Go to Today' });
    expect(link.getAttribute('href')).toBe('/today');
    expect(screen.queryByRole('link', { name: 'Go to Trackr' })).toBeNull();
  });

  it('signed out: the same page, Go to Trackr to 0a', () => {
    render(<NotFoundBody signedIn={false} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Nothing here');
    expect(screen.getByRole('link', { name: 'Go to Trackr' }).getAttribute('href')).toBe('/');
    expect(screen.queryByRole('link', { name: 'Go to Today' })).toBeNull();
  });

  it('hides the 404 code from screen readers (the heading says it)', () => {
    render(<NotFoundBody signedIn />);
    expect(screen.getByText('404').getAttribute('aria-hidden')).toBe('true');
  });
});

describe('9a server error', () => {
  it('shows Something broke and Try again calls the retry it was given', () => {
    const onRetry = vi.fn();
    render(<ServerErrorBody onRetry={onRetry} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Something broke');
    expect(screen.getByText('500').getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Go to Today' }).getAttribute('href')).toBe('/today');
  });
});
