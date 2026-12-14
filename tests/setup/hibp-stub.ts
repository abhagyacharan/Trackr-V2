import { createHash } from 'node:crypto';

/** Passwords the stubbed Have I Been Pwned range API reports as breached. */
export const BREACHED_TEST_PASSWORDS = ['password1234', 'qwerty12345'];

/** Every URL the stub answered, so tests can check only a hash prefix left the server. */
export const hibpCalls: string[] = [];

const sha1 = (s: string) => createHash('sha1').update(s).digest('hex').toUpperCase();

/**
 * Replaces global fetch for integration tests: answers api.pwnedpasswords.com/range/<prefix>
 * like the real API (suffix:count lines plus padding) and refuses every other outside host,
 * so tests never touch the network.
 */
export function installHibpStub(): void {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === 'api.pwnedpasswords.com') {
      hibpCalls.push(url.toString());
      const prefix = url.pathname.split('/').pop()!.toUpperCase();
      const lines = BREACHED_TEST_PASSWORDS.map(sha1)
        .filter((h) => h.startsWith(prefix))
        .map((h) => `${h.slice(5)}:42`);
      lines.push('0000000000000000000000000000000000A:0', '0000000000000000000000000000000000B:0');
      return new Response(lines.join('\r\n'), { status: 200 });
    }
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return realFetch(input, init);
    throw new TypeError(`Network is off in integration tests (${url.hostname})`);
  };
}
