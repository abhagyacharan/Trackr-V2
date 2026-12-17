// @vitest-environment jsdom
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type User = { id: string } | null;
const getUser = vi.fn<() => Promise<User>>();
const requireUser = vi.fn<() => Promise<{ id: string }>>();
vi.mock('@/server/auth/session', () => ({
  getUser: () => getUser(),
  requireUser: () => requireUser(),
}));

const getOwnedExercise = vi.fn<(userId: string, id: string) => Promise<unknown>>();
vi.mock('@/server/data/exercises', () => ({
  getOwnedExercise: (userId: string, id: string) => getOwnedExercise(userId, id),
}));
vi.mock('@/server/data/profile', () => ({
  getProfile: async () => ({ timeZone: 'Europe/London' }),
}));
vi.mock('@/modules/progress/components/lift-view', () => ({ LiftView: () => null }));
// next/font/local only works inside the Next build.
vi.mock('./fonts', () => ({
  bigShoulders: { variable: 'font-a' },
  sofiaSans: { variable: 'font-b' },
  themeScript: '',
}));

import NotFound from './not-found';
import RootError from './error';
import GlobalError from './global-error';
import LiftPage from './(app)/(tabs)/progress/[exerciseId]/page';

// vitest runs from the repo root (jsdom gives import.meta.url no file scheme).
const APP = join(process.cwd(), 'src', 'app');

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield relative(APP, path).replaceAll('\\', '/');
  }
}

/** The 9a page as served for a 404, rendered to its body text and links. */
async function notFoundBody() {
  const { container } = render(await NotFound());
  const html = container.innerHTML;
  cleanup();
  return html;
}

beforeEach(() => {
  getUser.mockReset();
  requireUser.mockReset();
  getOwnedExercise.mockReset();
});
afterEach(cleanup);

describe('app/not-found (9a)', () => {
  it('signed in: Go to Today', async () => {
    getUser.mockResolvedValue({ id: 'a' });
    render(await NotFound());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Nothing here');
    expect(screen.getByRole('link', { name: 'Go to Today' }).getAttribute('href')).toBe('/today');
  });

  it('signed out: Go to Trackr, to 0a', async () => {
    getUser.mockResolvedValue(null);
    render(await NotFound());
    expect(screen.getByRole('link', { name: 'Go to Trackr' }).getAttribute('href')).toBe('/');
    expect(screen.queryByRole('link', { name: 'Go to Today' })).toBeNull();
  });

  it('a failing session lookup still answers the 404 page, as signed out', async () => {
    getUser.mockRejectedValue(new Error('db down'));
    render(await NotFound());
    expect(screen.getByRole('link', { name: 'Go to Trackr' })).toBeTruthy();
  });
});

describe('an unknown URL and a not-owned id show the same 9a', () => {
  it('the lift page answers a not-owned id with notFound(), before anything streams', async () => {
    requireUser.mockResolvedValue({ id: 'user-b' });
    getOwnedExercise.mockResolvedValue(null); // user A's exercise, asked for by user B
    await expect(
      LiftPage({ params: Promise.resolve({ exerciseId: 'ex-of-user-a' }) }),
    ).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' });
    expect(getOwnedExercise).toHaveBeenCalledWith('user-b', 'ex-of-user-a');
    // No loading.tsx on that path, so the 404 status goes out with the page.
    const lift = [...files(APP)].filter((f) => f.startsWith('(app)/(tabs)/progress/[exerciseId]/'));
    expect(lift).toEqual(['(app)/(tabs)/progress/[exerciseId]/page.tsx']);
  });

  it('there is one not-found.tsx, at the root, so notFound() anywhere and unknown URLs render it', () => {
    const notFounds = [...files(APP)].filter((f) => /(^|\/)not-found\.tsx$/.test(f));
    expect(notFounds).toEqual(['not-found.tsx']);
  });

  it('the body does not depend on what was asked for, only on sign-in', async () => {
    getUser.mockResolvedValue({ id: 'user-b' });
    const forUnknownUrl = await notFoundBody();
    const forNotOwnedId = await notFoundBody();
    expect(forNotOwnedId).toBe(forUnknownUrl);
    expect(forUnknownUrl).not.toMatch(/exist|someone|another|owner|permission/i);
  });
});

describe('app/error and app/global-error (9a, 500)', () => {
  it('error: Something broke; Try again calls retry', () => {
    const retry = vi.fn();
    const reset = vi.fn();
    render(<RootError error={new Error('x')} reset={reset} retry={retry} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Something broke');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(reset).not.toHaveBeenCalled();
  });

  it('global-error renders its own document with the fonts and the same page', () => {
    const html = renderToStaticMarkup(
      <GlobalError error={new Error('x')} reset={() => {}} retry={() => {}} />,
    );
    expect(html).toMatch(/^<html[^>]*class="font-a font-b"/);
    expect(html).toContain('<body');
    expect(html).toContain('Something broke');
    expect(html).toContain('Try again');
    expect(html).toContain('<title>Something broke · Trackr</title>');
  });
});
