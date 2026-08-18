# QA Notes

Maintained by the qa-check skill. This file records confirmed product intent and recurring checks.

## Confirmed intents

- 2026-08-12: Demo mode uses browser storage and a hidden `Ctrl+Shift+A` admin shortcut.
- 2026-08-12: Live mode uses Supabase for shared stock, orders, cancellations, and private receipts.
- 2026-08-12: Receipt review occurs after the system reserves an order.
- 2026-08-12: Unconfigured social links stay hidden.
- 2026-08-12: The live admin opens through `?admin=1` or `Ctrl+Shift+A`. Superseded on 2026-08-17.
- 2026-08-17: The live admin opens at the `/admin` path. `?admin=1` and `Ctrl+Shift+A` stay as local fallbacks.
- 2026-08-17: The admin drawer returns the address to `/` when it closes.
- 2026-08-17: All document asset paths are root-absolute, so `/admin` loads the same files as `/`.
- 2026-08-17: The live admin also sets the release time and the pre-order close time.
- 2026-08-17: A batch date change keeps the batch identity, its stock, and its orders.
- 2026-08-17: The close time must be in the future. A past close time would open a different batch.
- 2026-08-17: The store copy reads the weekday from the release date. No page text assumes monday.
- 2026-08-17: The page ships with the production copy. Only demonstration mode replaces it.
- 2026-08-17: The live store never draws a payment code. A missing code shows "no payment code yet".
- 2026-08-17: The public stock line shows the live count only. It no longer claims a capacity.
- 2026-08-17: The batch line no longer shows the fixed label "batch 01".
- 2026-08-17: Step 2 asks for a name or a nickname, not a full name.
- 2026-08-17: Step 2 has an optional industry or occupation field. Its purpose is to connect customers in the same field.
- 2026-08-17: The store never charges for delivery. The customer pays the rider on arrival.
- 2026-08-17: Adam messages the delivery cost 1 to 2 days after the pre-order.
- 2026-08-17: The confirmation shows that message notice for a maxim order only.
- 2026-08-17: The database calculates the order total. The browser cannot change it.
- 2026-08-17: The about route is one plain green line. The fill animation is removed.
- 2026-08-12: The live admin manages prices and product images only. Superseded on 2026-08-15.
- 2026-08-12: Payment review remains in the Supabase Dashboard. Superseded on 2026-08-15.
- 2026-08-15: The live admin also manages stock, orders, payment review, and admin cancellation.
- 2026-08-15: Stock control sets the current batch and the weekly default together.
- 2026-08-15: Stock can never drop below the bottles that customers already reserved.
- 2026-08-15: A rejected payment does not cancel an order. The admin cancels it to release stock.
- 2026-08-15: Receipts stay private. Only a signed-in admin reads one through the Pages Function.
- 2026-08-15: The public destinations are `order`, `bottles`, and `about`.
- 2026-08-15: The order view is the default destination.
- 2026-08-15: The private wizard and confirmation states never become reloadable routes.
- 2026-08-15: Missing group and social URLs hide their actions.

## Decisions and conventions

- 2026-08-12: The public header has no admin or prototype controls.
- 2026-08-12: The store uses the portfolio map palette and local fonts.
- 2026-08-12: The reviewed build stays in demo mode until production credentials exist.
- 2026-08-12: Supabase Auth protects the admin session.
- 2026-08-12: Only `adamgemenez@gmail.com` can use live admin actions.

## Recurring problem areas

- Check quantity controls against shared stock before each release.
- Check lookup and cancellation with both the reference and phone number.
- Check that the private receipt bucket never exposes public URLs.
- Check failed and expired admin sessions before each release.
- Check the real Supabase password login manually after each authentication change.
- Check both product image upload paths before each release.
- Check the four order steps at 360, 768, and 1280 pixels.
- Check mobile widths 320 and 375 before each release. Both are blocking gates.
- Check that the bottles view keeps two columns when they stay readable, and that it
  stacks under text zoom.
- Check the order fold at 320 by 568, at 375 by 650, and at 375 by 800.
- Check browser Back and Forward across `order`, `bottles`, and `about`.
- Check that a reload from the wizard opens the public view of the current hash.
- Check that a stock change below the reserved count fails with a clear message.
- Check that an admin cancellation returns the bottles to the batch.
- Check that a signed-out browser cannot open a receipt URL.
- Check `/admin` on the deployed site after each deployment. It must open the drawer.
- Check that the fonts, the stylesheet, and the logo load on `/admin`.
- Check that a batch date change updates the order view, the bottles view, and the confirmation.
- Check that a close time in the past fails with a clear message.
- Check that a release date on a day other than monday shows the correct weekday.
- Check that no page text says prototype, preview, or placeholder before each release.
- Check that both payment codes show a real image before you accept real money.
- Check that the delivery choice never changes the order total.
- Check that a maxim confirmation shows the delivery cost notice and a pickup one does not.
- Check that an empty occupation shows no row in the order summary.
