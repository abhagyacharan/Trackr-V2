// Pure helpers of the 4h export sheet and the 4i counts: file names, sizes, wording.
import type { SettingsDto } from '@/server/data/settings';

export type ExportFormat = 'json' | 'csv';

/** The file name the server gave (Content-Disposition), or a plain fallback. */
export function filenameFromDisposition(header: string | null, format: ExportFormat): string {
  const m = header ? /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header) : null;
  const name = m?.[1] ? safeDecode(m[1]).replace(/[\\/]/g, '_').trim() : '';
  return name || `trackr-export.${format === 'json' ? 'json' : 'zip'}`;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** "412 KB", "1.3 MB", "820 B". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const formatCount = (n: number) => n.toLocaleString('en-GB');

const plural = (n: number, one: string, many: string) =>
  `${formatCount(n)} ${n === 1 ? one : many}`;

/** The "Included" list of 4h, with the user's own counts. */
export function includedLines(c: SettingsDto['counts']): string[] {
  const lines = [
    'Profile and preferences',
    'Split and its days',
    plural(c.exercises, 'exercise', 'exercises'),
    plural(c.sets, 'set', 'sets'),
    `${plural(c.habits, 'habit', 'habits')} and their ticks`,
  ];
  if (c.fitbitDays > 0)
    lines.push(`${plural(c.fitbitDays, 'Fitbit day', 'Fitbit days')} (activity, sleep, heart)`);
  return lines;
}

/** The "what goes" rows of 4i: [label, count]. */
export function deletionRows(c: SettingsDto['counts']): [string, string][] {
  return [
    [c.sets === 1 ? 'set' : 'sets', formatCount(c.sets)],
    [c.daysLogged === 1 ? 'day logged' : 'days logged', formatCount(c.daysLogged)],
    [
      `${c.fitbitDays === 1 ? 'Fitbit day' : 'Fitbit days'} (activity, sleep, heart)`,
      formatCount(c.fitbitDays),
    ],
    [c.habits === 1 ? 'habit and its ticks' : 'habits and their ticks', formatCount(c.habits)],
  ];
}
