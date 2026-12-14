// Weights are stored as integer grams (CLAUDE.md). These convert for display and input
// (architecture.md "Units"): kg shown to 0.25, lb to 0.5; steps 2.5 kg / 5 lb.

export type Units = 'kg' | 'lb';

export const G_PER_LB = 453.59237;

/** Highest weight the database accepts (1 000 kg). */
export const MAX_WEIGHT_G = 1_000_000;

/** Grams as the number shown in `units`: kg to the nearest 0.25, lb to the nearest 0.5. */
export function gToDisplay(g: number, units: Units): number {
  if (units === 'kg') return Math.round((g / 1000) * 4) / 4;
  return Math.round((g / G_PER_LB) * 2) / 2;
}

/** A number typed or stepped in `units`, as integer grams (`lb → g = round(lb × 453.59237)`). */
export function displayToG(value: number, units: Units): number {
  const g = Math.round(units === 'kg' ? value * 1000 : value * G_PER_LB);
  // Math.round(-0.4) is -0; keep plain 0.
  return g === 0 ? 0 : g;
}

/** One stepper step in grams: 2.5 kg, or 5 lb. */
export function stepG(units: Units): number {
  return units === 'kg' ? 2500 : displayToG(5, 'lb');
}
