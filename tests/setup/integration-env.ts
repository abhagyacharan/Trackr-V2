import { installHibpStub } from './hibp-stub';
import { loadLocalEnv, requireTestDatabaseUrl } from './load-env';

// Runs in each integration worker before the test files: point the app's `db` at the test
// database and keep email in the in-memory outbox. Secrets fall back to test-only values.
loadLocalEnv();
process.env.DATABASE_URL = requireTestDatabaseUrl();
process.env.BETTER_AUTH_URL ||= 'http://localhost:3000';
process.env.BETTER_AUTH_SECRET ||= 'integration-only-secret-integration-only-0123';
process.env.RESEND_API_KEY = '';
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';

installHibpStub();
