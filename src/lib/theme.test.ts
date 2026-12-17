// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { themeScript } from '@/app/fonts';

vi.mock('next/font/local', () => ({ default: () => ({ variable: '' }) }));

function run(systemLight: boolean) {
  const listeners: (() => void)[] = [];
  const mq = {
    matches: systemLight,
    addEventListener: (_: string, f: () => void) => listeners.push(f),
  };
  window.matchMedia = vi.fn(() => mq) as unknown as typeof window.matchMedia;
  new Function(themeScript)();
  return { flip: (light: boolean) => ((mq.matches = light), listeners.forEach((f) => f())) };
}

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('the head theme script', () => {
  it('follows the system until someone picks', () => {
    const sys = run(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    sys.flip(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('a choice wins over the system, and keeps winning when the system changes', () => {
    window.localStorage.setItem('trackr:theme', 'dark');
    const sys = run(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    sys.flip(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('ignores a stored value that is not a theme', () => {
    window.localStorage.setItem('trackr:theme', 'system');
    run(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('keeps the status bar colour when a theme-color meta is added back later', async () => {
    window.localStorage.setItem('trackr:theme', 'light');
    run(false);
    const m = document.createElement('meta');
    m.setAttribute('name', 'theme-color');
    m.setAttribute('content', '#141312');
    document.head.appendChild(m);
    await new Promise((r) => setTimeout(r, 0));
    expect(m.getAttribute('content')).toBe('#E8E6E1');
  });
});
