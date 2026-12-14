import { describe, expect, it } from 'vitest';
import { displayToG, gToDisplay, stepG } from './units';

describe('displayToG', () => {
  it('converts kg to integer grams', () => {
    expect(displayToG(100, 'kg')).toBe(100_000);
    expect(displayToG(62.5, 'kg')).toBe(62_500);
    expect(displayToG(0.25, 'kg')).toBe(250);
    expect(displayToG(0, 'kg')).toBe(0);
  });

  it('converts lb with round(lb × 453.59237)', () => {
    expect(displayToG(135, 'lb')).toBe(61_235);
    expect(displayToG(45, 'lb')).toBe(20_412);
    expect(displayToG(2.5, 'lb')).toBe(1_134);
    expect(Number.isInteger(displayToG(137.5, 'lb'))).toBe(true);
  });
});

describe('gToDisplay', () => {
  it('shows kg to the nearest 0.25', () => {
    expect(gToDisplay(100_000, 'kg')).toBe(100);
    expect(gToDisplay(62_500, 'kg')).toBe(62.5);
    expect(gToDisplay(61_235, 'kg')).toBe(61.25);
    expect(gToDisplay(20_120, 'kg')).toBe(20.0);
    expect(gToDisplay(20_130, 'kg')).toBe(20.25);
  });

  it('shows lb to the nearest 0.5', () => {
    expect(gToDisplay(61_235, 'lb')).toBe(135);
    expect(gToDisplay(100_000, 'lb')).toBe(220.5);
    expect(gToDisplay(0, 'lb')).toBe(0);
  });

  it('round-trips every display value without drift', () => {
    for (let lb = 0; lb <= 1000; lb += 0.5) expect(gToDisplay(displayToG(lb, 'lb'), 'lb')).toBe(lb);
    for (let kg = 0; kg <= 500; kg += 0.25) expect(gToDisplay(displayToG(kg, 'kg'), 'kg')).toBe(kg);
  });
});

describe('stepG', () => {
  it('is 2.5 kg or 5 lb', () => {
    expect(stepG('kg')).toBe(2_500);
    expect(stepG('lb')).toBe(2_268);
    expect(gToDisplay(displayToG(135, 'lb') + stepG('lb'), 'lb')).toBe(140);
  });
});
