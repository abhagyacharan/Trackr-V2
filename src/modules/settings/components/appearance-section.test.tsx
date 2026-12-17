// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyTheme, currentTheme, setTheme, THEME_COLOR, THEME_KEY } from '@/lib/theme';
import { AppearanceSection } from './appearance-section';

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLButtonElement;
const meta = () => document.querySelector('meta[name="theme-color"]') as HTMLMetaElement;

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.setAttribute('data-theme', 'dark');
  document.head.innerHTML =
    '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#141312">';
});
afterEach(cleanup);

describe('4a Appearance', () => {
  it('shows the theme on the page, Light and Dark only', () => {
    render(<AppearanceSection />);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Light', 'Dark']);
    expect(radio('Dark').getAttribute('aria-checked')).toBe('true');
  });

  it('switches the whole page, the status bar colour and keeps the choice', async () => {
    render(<AppearanceSection />);
    await act(async () => fireEvent.click(radio('Light')));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(meta().getAttribute('content')).toBe(THEME_COLOR.light);
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light');
    expect(radio('Light').getAttribute('aria-checked')).toBe('true');
  });

  it('a tap on the chosen theme keeps it', async () => {
    render(<AppearanceSection />);
    await act(async () => fireEvent.click(radio('Dark')));
    expect(currentTheme()).toBe('dark');
  });

  it('follows a change made elsewhere (another tab or the head script)', async () => {
    render(<AppearanceSection />);
    await act(async () => applyTheme('light'));
    expect(radio('Light').getAttribute('aria-checked')).toBe('true');
  });

  it('still switches when storage is blocked', () => {
    const orig = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });
    try {
      setTheme('light');
      expect(currentTheme()).toBe('light');
    } finally {
      Object.defineProperty(window, 'localStorage', orig);
    }
  });
});
