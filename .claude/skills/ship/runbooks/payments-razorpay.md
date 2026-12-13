# Runbook: payments in India with Razorpay

From Ledge Premium (₹89 a month, ₹799 a year, live 2026-12-10; full guide in Ledge: `docs/guides/razorpay.md`). Waiting time: **account activation and the website review take days.** Start in week one, while building.

## How it fits

```
Settings › Billing → server creates a subscription (secret key, server only)
  → Razorpay Checkout pop-up → signed answer → server checks the signature AND refetches the subscription → Premium
Razorpay → signed webhook → /api/billing/webhook → refetch → store status and period
```

- **Only the server decides who is Premium**, from a signed answer or a signed webhook, and it refetches the subscription from Razorpay before saving (late or out-of-order events cannot undo a cancel).
- Webhook: verify the signature over the **raw body** in constant time; remember the event id and ignore repeats (delivery is at least once); forget the id if saving fails so the retry works; find the subscription only by its id; answer 200 fast.
- Card and UPI details never reach your server.

## Week one (the slow part)

1. Create the account. Activation asks for PAN, address proof, a bank account in your name, business type (individual or sole proprietor without GST is fine to start **(check)**), category (software / SaaS), and your live website.
2. **The website review reads your site.** Have these public and linked from the footer, signed out: About (the landing page), Pricing, Terms, Privacy, Refund and cancellation, Contact (a real email you read, your name and city). What you sell must match the description you gave.
3. Subscriptions may need enabling in Live mode separately after activation; ask support if it is greyed out **(check)**.
4. GST registration is not needed under ₹20 lakh a year turnover **(check)**; ask a CA once money comes in.

## Test mode (no server needed)

1. Test API keys; two plans (monthly and yearly); a webhook secret. Plan ids go in env (`RAZORPAY_PLAN_ID`, `RAZORPAY_PLAN_ID_YEARLY`).
2. Localhost cannot receive webhooks: test the full loop on the deployed server, still in Test mode, with test cards and UPI ids.
3. Allow `checkout.razorpay.com` (and its frames and API hosts) in the Content Security Policy; watch the console during Checkout.

## Live

Test and Live are separate worlds: make live keys, the same plans again, and a live webhook with a **new** secret. Replace every `RAZORPAY_*` value on the server and restart. Buy once yourself with a second account and a real ₹ payment; check the badge, a 200 on the webhook page, the transaction; then cancel and refund. Live keys never go on a laptop.

## Behaviours worth copying

- **Cancel at once** and keep Premium until a stored `paid_until`. A cancel scheduled for the cycle end still showed "Active" in the dashboard with nothing in the API to confirm it.
- **Resume** creates a new subscription with `start_at` = `paid_until`, so nothing is charged twice; Razorpay takes a refundable ₹5 at approval.
- **One subscription per person**; a second Upgrade reuses the unpaid one; switching monthly and yearly before paying cancels the unpaid one first.
- Statuses that count as paid: `authenticated`, `active`, `pending` (Razorpay retrying), and `cancelled` until the paid period ends. Decide whether `authenticated` (mandate approved) or only `active` (first charge done) turns Premium on; with UPI AutoPay the gap can be long.
- An owner-only "End now" for after a refund in the dashboard.
- Free counts restart when Premium ends mid-month.
- Say "India only, in rupees" wherever prices show until international payments exist.

## Day to day

Refunds happen in the dashboard (Payments → Refund; Razorpay usually keeps its fee). "I paid but I'm Free": check the subscription status and failed webhook deliveries, then resend (safe, because events are deduplicated and refetched). Price change: a new plan; existing subscribers keep theirs. Leaked secret: regenerate, update `.env`, restart.
