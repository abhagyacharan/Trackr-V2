/** Seven-segment digits as SVG markup, for the PR clock and the footer's gym clock (0a Home). */

const SEG: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  ' ': '',
};

export function digit(x: number, y: number, ch: string, w = 60, h = 110, th = 12): string {
  const on = SEG[ch] ?? '';
  const hz = (x0: number, y0: number) =>
    `${x0 + th / 2},${y0} ${x0 + w - th / 2},${y0} ${x0 + w},${y0 + th / 2} ${x0 + w - th / 2},${y0 + th} ${x0 + th / 2},${y0 + th} ${x0},${y0 + th / 2}`;
  const vt = (x0: number, y0: number, l: number) =>
    `${x0},${y0 + th / 2} ${x0 + th / 2},${y0} ${x0 + th},${y0 + th / 2} ${x0 + th},${y0 + l - th / 2} ${x0 + th / 2},${y0 + l} ${x0},${y0 + l - th / 2}`;
  const hh = (h - th) / 2;
  const s: Record<string, string> = {
    a: hz(x, y),
    g: hz(x, y + hh),
    d: hz(x, y + 2 * hh),
    f: vt(x - th / 2, y + th / 2, hh),
    b: vt(x + w - th / 2, y + th / 2, hh),
    e: vt(x - th / 2, y + hh + th / 2, hh),
    c: vt(x + w - th / 2, y + hh + th / 2, hh),
  };
  return Object.entries(s)
    .map(([k, pts]) => `<polygon class="${on.includes(k) ? 'lit' : 'off'}" points="${pts}"/>`)
    .join('');
}

/** A lift on the PR clock: weight like '17.5' (two digits, a point, one decimal), ×, reps. */
export function liftMarkup(weight: string, reps: string): string {
  const [ip, fp = '0'] = weight.split('.');
  let s = '';
  ip.padStart(2, ' ')
    .split('')
    .forEach((c, k) => {
      s += digit(34 + k * 84, 22, c);
    });
  s += `<rect class="lit" x="${34 + 2 * 84 - 18}" y="120" width="12" height="12" rx="2"/>`;
  s += digit(34 + 2 * 84, 22, fp);
  const cx = 34 + 3 * 84 + 44;
  s += `<g transform="translate(${cx} 77) rotate(45)"><rect class="lit" x="-20" y="-5" width="40" height="10" rx="2"/><rect class="lit" x="-5" y="-20" width="10" height="40" rx="2"/></g>`;
  reps
    .padStart(2, ' ')
    .split('')
    .forEach((c, k) => {
      s += digit(34 + 3 * 84 + 100 + k * 84, 22, c);
    });
  return s;
}

/** HH:MM on the footer's gym clock; the colon is lit when `colon`. */
export function clockMarkup(hh: string, mm: string, colon: boolean): string {
  const dot = (y: number) =>
    `<rect class="${colon ? 'lit' : 'off'}" x="150" y="${y}" width="10" height="10" rx="2"/>`;
  return `${digit(14, 6, hh[0], 48, 88, 10)}${digit(84, 6, hh[1], 48, 88, 10)}${dot(30)}${dot(62)}${digit(184, 6, mm[0], 48, 88, 10)}${digit(254, 6, mm[1], 48, 88, 10)}`;
}
