# Runbook: email, email verification and Google sign-in

From Ledge's Google sign-in, password reset and going-public work. Waiting time: email domain DNS a few hours; Google branding verification days, and it needs the domain verified in Search Console first. Start both in week one.

## Email (Resend)

1. Add the sending domain in Resend and the DNS records it gives (SPF, DKIM, optionally DMARC) at Cloudflare. Wait for "verified".
2. Set `RESEND_API_KEY` and `EMAIL_FROM` (`App <no-reply@yourdomain.com>`) on the server only.
3. In development and tests, send to an in-memory outbox and print links in the console; never require a key locally.
4. Without the key in production, hide flows that need email (forgot password) and refuse open sign-up if verification is required, with a log line saying why.
5. A feedback form can email the owner with Reply-To set to the sender; rate-limit it.

## Email verification (open sign-up)

- Required for email-and-password sign-ups once strangers can join: the people paying must have real addresses, and Google can link only to verified accounts.
- Mark existing accounts verified in a migration when you turn it on. Google accounts count as verified.
- Sign-up then shows "Check your inbox"; an unverified sign-in shows a clear message with a rate-limited "Send the link again".

## Google sign-in

1. Google Cloud Console: a project, the OAuth consent screen (app name, support email, logo, home page, privacy policy and terms URLs on your domain), then an OAuth client (web) with the redirect URI your auth library documents (Better Auth: `https://<domain>/api/auth/callback/google` **(check)**).
2. **Branding verification:** verify the domain in Google Search Console first (a DNS TXT record), then submit. Until it passes, users may see the app as unverified. Retry 24 hours after the domain verifies if it is refused.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; show the button only when both exist.
4. Follow the sign-up switch: a "user create" hook refuses new users when sign-up is closed, so Google cannot bypass it.
5. Link Google to an existing account only when that account's email is verified (stops someone pre-registering another person's address).
6. Accounts made with Google can set a password later in Settings; features that re-check a password need one.

## Auth basics that bit Ledge

- Password forms use `method="post"`, so a submit before hydration never puts a password in the URL.
- Sign-in and sign-up go through the auth library's HTTP routes, so its rate limiter applies (direct server calls bypass it).
- Behind a proxy, rate limits must read the one client-IP header the proxy overwrites (`cf-connecting-ip`), or the whole world counts as one visitor.
- In development, a different port than `BETTER_AUTH_URL` gives "Invalid origin": trust any localhost port in development only.
- One message for unknown email and wrong password; no account-enumeration hints.
- Show-password buttons on every password field (typing blind on a phone fails).
