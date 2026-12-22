<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# iCredit (Rivhit) — Teva Bike IS connected

- The live site is connected to iCredit. The token is the Vercel env var `ICREDIT_PRIVATE_TOKEN` (Production). Never say "we are not connected to iCredit"; never print the token or commit it.
- Coding sessions do not hold the token, so they cannot call the account directly. Account actions must run in server code on the site (see `app/api/darom-2027/route.ts` for the pattern).
- Built today: one-time payments for events only (`GetUrl` + IPN). Nothing in this repo reads or changes monthly standing orders (הוראות קבע) yet.
- iCredit's API does support standing orders. Base: `https://icredit.rivhit.co.il/API/PaymentPageRequest.svc` (method list at `/help`; guide: https://rivhit-api.readme.io/docs/recurring-sales).
  - `RecurringSaleList`: find a customer's standing order by email/phone, using the `GroupPrivateToken` of the payment page.
  - `RecurringSaleDetails`: current amount, items and charge settings.
  - `RecurringSaleUpdateItems`: change the items and amount (e.g. ₪550 → ₪300).
  - `RecurringSaleUpdate`: change charge day, end date, active flag. It has no amount field.
  - `RecurringSaleCancel`: delete the standing order.
- Unverified: whether `ICREDIT_PRIVATE_TOKEN` belongs to the page the club's standing orders were created on. Check with the read-only `RecurringSaleList` first.
- Changing a real customer's charge needs Beni's explicit approval of the customer, the old amount and the new amount.
