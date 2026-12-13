import { getOutbox } from '@/server/email';
import { env, features } from '@/server/env';

export const dynamic = 'force-dynamic';

const LINK = /https?:\/\/[^\s<>"']+/g;

/**
 * Dev and e2e only: the emails the in-memory outbox holds, newest first, with the links in
 * each. 404 unless ENABLE_DEV_OUTBOX=1 and RESEND_API_KEY is unset (e2e runs a production
 * build, so this is keyed on the env flag, not NODE_ENV).
 */
export async function GET(request: Request) {
  if (!features(env).devOutbox) {
    return Response.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  const to = new URL(request.url).searchParams.get('to')?.trim().toLowerCase();
  const data = getOutbox()
    .filter((m) => !to || m.to.toLowerCase() === to)
    .map((m) => ({ to: m.to, subject: m.subject, text: m.text, links: m.text.match(LINK) ?? [] }));
  return Response.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });
}
