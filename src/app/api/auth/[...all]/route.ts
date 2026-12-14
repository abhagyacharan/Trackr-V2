import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/server/auth/auth';

// Every Better Auth endpoint under /api/auth (sign-up, sign-in, callbacks, verify, reset...).
export const { GET, POST } = toNextJsHandler(auth);
