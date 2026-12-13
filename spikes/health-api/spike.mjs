// Spike: can Trackr read daily activity from the Google Health API with a personal
// Google account in Testing mode, and how long does the refresh token live?
// Throwaway. Node 22+, no dependencies. See README.md in this folder.
//
// Run: GOOGLE_HEALTH_CLIENT_ID=... GOOGLE_HEALTH_CLIENT_SECRET=... node spikes/health-api/spike.mjs
// Tokens are kept in memory only and never printed.

import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';

const CLIENT_ID = process.env.GOOGLE_HEALTH_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_HEALTH_CLIENT_SECRET;
if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Set GOOGLE_HEALTH_CLIENT_ID and GOOGLE_HEALTH_CLIENT_SECRET (a "Web application" OAuth client).');
  process.exit(1);
}
const PORT = 8765;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
const BASE = 'https://health.googleapis.com/v4';
const TYPES = ['steps', 'active-minutes', 'total-calories', 'distance'];

const b64url = (b) => b.toString('base64url');
const verifier = b64url(randomBytes(32));
const challenge = b64url(createHash('sha256').update(verifier).digest());
const state = b64url(randomBytes(16));

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
Object.entries({
  client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: 'code', scope: SCOPE,
  access_type: 'offline', prompt: 'consent', state,
  code_challenge: challenge, code_challenge_method: 'S256',
}).forEach(([k, v]) => authUrl.searchParams.set(k, v));

const civil = (d) => ({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() });

async function run(code) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT,
      grant_type: 'authorization_code', code_verifier: verifier,
    }),
  });
  const tok = await res.json();
  if (!res.ok) { console.error('Token exchange failed:', tok); return; }
  console.log('\n== Token');
  console.log('scope granted:', tok.scope);
  console.log('access token expires in (s):', tok.expires_in);
  console.log('refresh token present:', Boolean(tok.refresh_token));
  console.log('refresh_token_expires_in (s):', tok.refresh_token_expires_in ?? 'not sent',
    tok.refresh_token_expires_in ? `(~${(tok.refresh_token_expires_in / 86400).toFixed(1)} days)` : '');

  const auth = { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json' };
  const end = new Date(); end.setDate(end.getDate() + 1); // exclusive: through today
  const start = new Date(); start.setDate(start.getDate() - 6);

  for (const t of TYPES) {
    const r = await fetch(`${BASE}/users/me/dataTypes/${t}/dataPoints:dailyRollUp`, {
      method: 'POST', headers: auth,
      body: JSON.stringify({ range: { start: { date: civil(start) }, end: { date: civil(end) } }, windowSizeDays: 1 }),
    });
    const body = await r.json().catch(() => ({}));
    console.log(`\n== ${t}: HTTP ${r.status}`);
    console.log(JSON.stringify(body, null, 2).slice(0, 2500));
  }

  const id = await fetch(`${BASE}/users/me/identity`, { headers: auth });
  console.log(`\n== identity (path guessed): HTTP ${id.status}`);
  console.log((await id.text()).slice(0, 500));
  console.log('\nNote the time now and compare today\'s steps with the Fitbit app (freshness).');
}

const server = createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT);
  if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
  if (u.searchParams.get('state') !== state) { res.writeHead(400).end('state mismatch'); return; }
  const err = u.searchParams.get('error');
  res.writeHead(200, { 'content-type': 'text/plain' }).end(err ? `Error: ${err}` : 'Done. Back to the terminal.');
  server.close();
  if (err) { console.error('Consent error:', err); return; }
  await run(u.searchParams.get('code'));
});
server.listen(PORT, '127.0.0.1', () => {
  console.log('Open this URL in a browser signed in to the Google account with the Fitbit:\n');
  console.log(authUrl.toString());
});
