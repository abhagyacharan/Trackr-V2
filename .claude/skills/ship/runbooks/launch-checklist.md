# Runbook: before strangers sign up

Ledge's launch, as a checklist. Copy the lines that apply into the project's `docs/launch-checklist.md`, ordered by waiting time.

## Start in week one (outside waits)

- [ ] Domain on Cloudflare, auto-renew on
- [ ] Hosting account and machine (Oracle ARM capacity can take days)
- [ ] Email sending domain verified (SPF, DKIM)
- [ ] Google OAuth consent screen and branding verification (domain in Search Console first)
- [ ] Payment provider activation and website review (Razorpay; a merchant of record for abroad)

## Security

- [ ] Secret scan (gitleaks) in CI over the full history; no key ever in a committed example file
- [ ] Env validated at start; every `.env.example` variable reaches the container (a test); the app logs which optional features are on
- [ ] Ownership test for every user-owned table; ownership also enforced by foreign keys where possible
- [ ] Rate limits on sign-in, sign-up, password checks, AI calls, feedback; real client IP behind the proxy
- [ ] Email verification required for open email sign-up
- [ ] Security headers (CSP allowing only what is needed, `nosniff`, `Referrer-Policy`, frame-ancestors none, HSTS)
- [ ] Outbound requests to user-supplied URLs are allowlisted (push endpoints, image fetches)
- [ ] Webhooks: signature on the raw body, event deduplication, refetch before saving
- [ ] `pnpm audit --prod` clean or reviewed
- [ ] Service worker caches static files only (no private pages or API answers survive sign-out)

## Money and limits

- [ ] Free and paid limits counted on the server, before calling a paid API
- [ ] The owner account has no limits (`OWNER_EMAIL`)
- [ ] An owner-only admin view: counts and usage only, never users' content
- [ ] AI usage recorded as counts with a dated price table; a daily guard per person

## Legal and trust

- [ ] Public pages: About, Pricing, Terms, Privacy, Refunds, Contact, linked from the footer, readable signed out
- [ ] Privacy names every outside service that sees data (AI provider, email, payments, hosting) and what the owner can and cannot see
- [ ] Export everything (JSON, CSV) and delete account (typed confirmation and a password or fresh sign-in)
- [ ] "Agree to Terms and Privacy" line on sign-up
- [ ] Where payments are accepted from is stated next to prices

## Operations

- [ ] Health check route that checks the database; outside uptime alert on it
- [ ] Nightly backups, encrypted (`age`), copied off the machine; alert when they stop
- [ ] A practice restore done on the real server
- [ ] One-command or on-push deploy that keeps the old version when the new one is unhealthy
- [ ] Migrations as a one-shot step, never on web requests
- [ ] A feedback channel in the app (emailed to the owner)

## Product polish people notice

- [ ] Link previews (Open Graph and X card image, titles, descriptions) built from the real public URL at request time
- [ ] Installable: manifest, maskable icons, an install guide with real screenshots
- [ ] Not-found page that never confirms a private page exists
- [ ] Show-password buttons; no keyboard popping up on sheets on touch screens
- [ ] e2e smoke and accessibility audit green in CI; checked on a real phone in each theme

## After launch

- [ ] Run `/retro` on the launch
- [ ] Watch errors, webhook failures and sign-ups for the first week
