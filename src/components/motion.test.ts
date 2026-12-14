import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DURATION, EASE_OUT, EASE_OUT_CSS } from './motion';

// Motion takes numbers, the CSS takes tokens: keep the two equal.
const tokens = readFileSync('docs/design/tokens.css', 'utf8');
const token = (name: string) => tokens.match(new RegExp(`--${name}:\\s*([^;]+);`))![1].trim();

describe('motion constants match tokens.css', () => {
  it('durations', () => {
    expect(`${DURATION.fast * 1000}ms`).toBe(token('duration-fast'));
    expect(`${DURATION.base * 1000}ms`).toBe(token('duration-base'));
    expect(`${DURATION.slow * 1000}ms`).toBe(token('duration-slow'));
  });
  it('ease-out', () => {
    expect(EASE_OUT_CSS).toBe(token('ease-out'));
    expect(EASE_OUT).toHaveLength(4);
  });
});
