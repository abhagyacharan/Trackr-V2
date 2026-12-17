import { todayIn } from '@/modules/today/dates';
import { buildExport, exportCsvZip } from '@/server/data/export';
import { fail, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 4h: GET /api/export?format=json|csv (spec m4-account-data "Frozen contracts"). 5 an hour per
// user. Never cached: the file is the signed-in user's whole data set.
const limiter = createLimiter({ limit: 5, windowMs: 60 * 60_000 });

const FORMATS = ['json', 'csv'] as const;
type Format = (typeof FORMATS)[number];
const isFormat = (s: string | null): s is Format => FORMATS.includes(s as Format);

export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const format = new URL(request.url).searchParams.get('format');
  if (!isFormat(format)) return fail(400, 'bad_format');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  try {
    const data = await buildExport(userId);
    // The filename's date in the profile's zone (UTC, as everywhere, if the row is missing).
    const zone = data.profile?.timeZone;
    const date = todayIn(typeof zone === 'string' ? zone : 'UTC', new Date(data.exportedAt));
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (format === 'json') {
      return new Response(JSON.stringify(data, null, 2), {
        headers: {
          ...headers,
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="trackr-export-${date}.json"`,
        },
      });
    }
    const zip = exportCsvZip(data);
    // fflate allocates a plain ArrayBuffer; TypeScript only sees ArrayBufferLike.
    return new Response(zip as Uint8Array<ArrayBuffer>, {
      headers: {
        ...headers,
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="trackr-export-${date}.zip"`,
        'Content-Length': String(zip.byteLength),
      },
    });
  } catch (err) {
    console.error('[export] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
