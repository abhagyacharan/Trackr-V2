// Better Auth logs some messages with the email address in them (for example "Sign-up attempt
// for existing email: ..."). Email addresses are sensitive and never logged, so every Better
// Auth log line goes through this redaction first.

const EMAIL = /[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+\.[^\s@"'<>(),;:]+/g;

export function redactEmails(s: string): string {
  return s.replace(EMAIL, '[email]');
}

function redactArg(arg: unknown): unknown {
  if (typeof arg === 'string') return redactEmails(arg);
  if (arg instanceof Error) return `${arg.name}: ${redactEmails(arg.message)}`;
  if (arg === null || arg === undefined || typeof arg !== 'object') return arg;
  try {
    return redactEmails(JSON.stringify(arg));
  } catch {
    return '[unserialisable]';
  }
}

type Level = 'debug' | 'info' | 'warn' | 'error';

export function logAuth(level: Level, message: string, ...args: unknown[]): void {
  const line = `[auth] ${redactEmails(message)}`;
  const rest = args.map(redactArg);
  if (level === 'error') console.error(line, ...rest);
  else if (level === 'warn') console.warn(line, ...rest);
  else console.log(line, ...rest);
}
