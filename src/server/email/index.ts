import { env } from '../env';

export type Email = { to: string; subject: string; text: string; html: string };
export type OutboxEntry = Email & { sentAt: Date };

const OUTBOX_MAX = 200;

// On globalThis so every route bundle in one Node process (Next compiles route handlers
// separately) shares the same outbox.
const store = globalThis as unknown as { __trackrOutbox?: OutboxEntry[] };
const outbox = (): OutboxEntry[] => (store.__trackrOutbox ??= []);

/**
 * Sends an email through Resend (over fetch) when RESEND_API_KEY is set, else keeps it in
 * an in-memory outbox (dev, tests). Never logs the address: at most the subject.
 */
export async function sendEmail(email: Email): Promise<void> {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    const box = outbox();
    box.push({ ...email, sentAt: new Date() });
    if (box.length > OUTBOX_MAX) box.splice(0, box.length - OUTBOX_MAX);
    if (process.env.NODE_ENV === 'production') {
      console.warn(`[email] RESEND_API_KEY unset, kept in the outbox: ${email.subject}`);
    }
    return;
  }

  const from = env.EMAIL_FROM;
  if (!from) throw new Error('[email] EMAIL_FROM is required when RESEND_API_KEY is set');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
    }),
  });
  if (!res.ok) {
    // The response body can echo the address back, so it is not logged.
    throw new Error(`[email] Resend refused "${email.subject}" with status ${res.status}`);
  }
  console.log(`[email] sent: ${email.subject}`);
}

/** Outbox entries, newest first. Empty when Resend is in use. */
export function getOutbox(): OutboxEntry[] {
  return [...outbox()].reverse();
}

export function clearOutbox(): void {
  outbox().length = 0;
}
