# Runbook: charging people outside India

Not built in Ledge yet (Premium is India only). Written 2026-12-09 from Ledge's parked plan and a quick look at current providers; **every fee below is (check)**: read each provider's pricing page and payout docs, and ask a CA about GST on exports (LUT) before choosing.

## The decision

| Route                                                                            | Who handles foreign sales tax (EU VAT, UK VAT, US states) | Rough cost per sale **(check)**                                                                                                                                        | Fit                                                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Merchant of record (MoR)**: Dodo Payments, Paddle, Creem, Polar, Lemon Squeezy | The MoR: it is the legal seller and files the tax         | Dodo about 4% + $0.40 (+1.5% outside the US, +0.5% subscriptions); Paddle and Lemon Squeezy about 5% + $0.50; Creem about 3.9% + $0.40; Polar 4 to 5% + $0.40 to $0.50 | **Recommended** for a solo founder selling abroad          |
| Razorpay international cards                                                     | You                                                       | about 3% plus forex and GST **(check)**                                                                                                                                | Only if sales abroad are rare and taxes are handled by you |
| Stripe                                                                           | You (Stripe Tax helps, you still register and file)       | about 2.9% + 30¢ plus Tax fees                                                                                                                                         | Stripe India has limited new-account access **(check)**    |

**Recommendation:** keep Razorpay for Indian customers (UPI AutoPay is what Indians expect) and add one merchant of record for everyone else. Dodo Payments is built with Indian sellers in mind; Paddle is the longest-running. Compare the **effective** rate for a typical subscriber (reviewers put MoR totals around 5.5 to 6.5%) and the **payout** fee to an Indian bank account (Dodo lists $5 + 1% per international payout **(check)**).

## Product rules (from Ledge's parked plan)

- Show prices by the visitor's country (Cloudflare's `CF-IPCountry` header) with a manual "₹ / $" switch.
- **Charge by the plan's currency**, never by the detected country: one plan per currency and period, so faking a country gets nothing cheaper.
- Ledge's chosen prices: ₹89 / ₹799 in India; $3 a month / $29 a year elsewhere.
- One entitlement table, many providers: store `provider`, `provider_subscription_id`, status and paid-until; Premium is the same rule whatever the provider. Each provider has its own signed webhook route.
- Price display code needs a currency input (Ledge: `PRICING` in `src/modules/site/content.ts` and the NumberFlow format), and the FAQ and legal pages must name both providers.

## Steps

1. Choose the MoR; open the account in week one (they review the business and the website too: pricing, terms, privacy, refunds, contact).
2. Create products and prices in USD (monthly, yearly); a webhook endpoint and secret; test mode first.
3. Add the provider behind the same entitlement rule, with its own webhook (signature check on the raw body, event deduplication, refetch before saving, as with Razorpay).
4. Update the pricing page, legal pages (the MoR is the seller abroad), and Settings › Billing for both paths.
5. Live: new keys and a new webhook secret; one real purchase from a foreign card; refund it.
