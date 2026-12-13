import { sql } from 'drizzle-orm';
import { db } from '@/server/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const version = process.env.GIT_SHA || 'dev';
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: true, version });
  } catch {
    return Response.json({ ok: false, db: false, version }, { status: 503 });
  }
}
