# aquryu brew

Mobile-first bottled cold brew pre-order funnel for Davao City.

The phone is the primary interface. The base styles target 320 to 375 pixels.
Larger screens only add space through `min-width` rules.

## Public views

The store has three public destinations plus one public task destination:

- `#order`: the default view. It shows the batch state, the headline, live stock,
  live prices, both order actions, and one trust line.
- `#bottles`: both bottles side by side, with live prices, images, sizes, and stock.
- `#about`: one vertical route timeline with four milestones.
- `#lookup`: the reference and phone lookup, with customer cancellation.

The pre-order wizard and the confirmation are private view states. They have no
hash of their own, so a reload never opens an empty order form.

The order view and the bottles view ship without a Facebook group URL. Every group
call to action stays hidden until `socials.facebookGroup` in `config.js` has a value.

## Current state

- Live: https://aquryu-brew-prototype.pages.dev/
- The live site is a supplier preview with shared Supabase orders and stock.
- Real payments remain disabled until the payment QR images are available.
- Products: black cold brew and cold brew latte
- Demo mode uses browser `localStorage`.
- Live mode uses a Cloudflare Pages Function and Supabase.
- Live mode shares stock, orders, cancellations, and private receipts.
- GCash and GoTyme use QR payment with background receipt review.

## Local use

```bash
python3 -m http.server 4173
node --check app.js
node smoke-test.js
npm run test:browser
```

The browser suite needs the static server on port 4173. It runs at 375 by 800
pixels by default, and it checks 320 and 375 pixels as release gates.

The production configuration uses `/api/orders`. Open `/admin` to open the admin drawer.
A local static server has no `/admin` file, so use `?admin=1` or `Ctrl+Shift+A` there.

## Cloudflare deployment

Run these commands from the project folder:

```bash
npx wrangler login
npm run build
npx wrangler pages project create aquryu-brew-prototype --production-branch main
npx wrangler pages secret put SUPABASE_URL --project-name aquryu-brew-prototype
npx wrangler pages secret put SUPABASE_SERVICE_ROLE_KEY --project-name aquryu-brew-prototype
npx wrangler pages secret put SUPABASE_ANON_KEY --project-name aquryu-brew-prototype
npm run deploy
```

Skip the project creation command when the project already exists.
Each secret command asks for its value without adding the value to source code.

Open the deployed admin page at:

```text
https://aquryu-brew-prototype.pages.dev/admin
```

The build copies `index.html` to `dist/admin.html`. Cloudflare Pages serves that file
at the clean `/admin` path. Pages sends `/admin/` and `/admin.html` to `/admin`.
The drawer closes back to `/`, so a copied link never carries the admin address.

## Custom domain

The store answers at `brew.aquryu.space`. The `aquryu.space` zone already uses the
Cloudflare nameservers `jobs.ns.cloudflare.com` and `nucum.ns.cloudflare.com`, so
Cloudflare creates the DNS record for you.

Dashboard steps:

1. Open Workers and Pages, then open the `aquryu-brew-prototype` project.
2. Open the `Custom domains` tab.
3. Select `Set up a custom domain`.
4. Enter `brew.aquryu.space` and confirm.
5. Accept the `CNAME` record that Cloudflare proposes.
6. Wait for the status to change from `Initializing` to `Active`.

The certificate normally becomes active in a few minutes. Do not proxy the record
through a second service. Deploy once to the `main` branch before you attach the
domain, because the custom domain follows the production branch.

## Production setup

1. Apply every SQL file under `supabase/migrations/` in filename order.
2. Set `SUPABASE_URL` as a Cloudflare Pages secret.
3. Set `SUPABASE_SERVICE_ROLE_KEY` as a Cloudflare Pages secret.
4. Keep `apiUrl` set to `/api/orders` in `config.js`.
5. Build the publication bundle in `dist/`.
6. Deploy the bundle to Cloudflare Pages.

Never put the service-role key in `config.js` or the publication bundle.

Example commands:

```bash
npx wrangler pages secret put SUPABASE_URL --project-name aquryu-brew-prototype
npx wrangler pages secret put SUPABASE_SERVICE_ROLE_KEY --project-name aquryu-brew-prototype
npx wrangler pages secret put SUPABASE_ANON_KEY --project-name aquryu-brew-prototype
npm run deploy
```

## Admin page

Supabase Auth checks the email and password.
Only the email in `ADMIN_EMAIL` can use the admin actions.
The Supabase access token stays in a secure, HTTP-only cookie.
The admin session follows the Supabase access-token expiry and normally lasts one hour.
Product images stay in the private `brew-product-images` bucket.
The Pages Function serves each image to the store without exposing Supabase credentials.

The live admin page does five jobs:

1. Prices. It changes both product prices.
2. Images. It changes both product images.
3. Stock. It sets the bottle count for the current batch and the weekly default.
   The database refuses any count below the bottles that customers already reserved.
4. Schedule. It sets the release time and the pre-order close time of the current batch.
5. Orders and payments. It lists every order with the full delivery detail, opens each
   receipt, marks a payment `verified` or `rejected`, and cancels an order.

An admin cancellation returns the bottles to the batch immediately. Use it after you
reject a payment, or the bottles stay reserved.

## Batch schedule

Without an admin change, the database sets each batch automatically. The release is the
next Monday at 08:00 Asia/Manila. Pre-orders close 12 hours before, at Sunday 20:00.

The `schedule` control on the admin page changes both times for the current batch. The
batch keeps its identity, its stock, and its orders. The batch code follows the new
release date, for example `batch-20260904`.

The rules are:

- The close time must come before the release time.
- The close time must be in the future.
- The release time must be within one year.
- Another batch must not already use that release date.

Caution: do not use the schedule control to stop sales now. A close time in the past
would open a different batch with the default stock. To stop sales now, set the stock
to the reserved count.

The store copy reads the weekday from the stored release date. A Friday batch shows
Friday. No page text assumes Monday.

Receipts stay in the private `brew-receipts` bucket. The Pages Function streams each
receipt at `/api/orders?asset=receipt&ref=AQ-XXXXXX`, and only a signed-in admin can
read it. No public or signed receipt URL ever leaves the server.

The order list carries customer names, phone numbers, and addresses. Open the admin
page only on a device you control.

## Order details

The customer gives a name or a nickname. A full name is not required.

The customer can also give an industry or occupation. The field is optional. Its purpose
is to connect customers who work in the same field. The store keeps it with the order and
shows it in the admin order list.

The store never charges for delivery. The customer pays the rider on arrival. Adam
messages the delivery cost 1 to 2 days after the pre-order. The confirmation tells a
maxim customer to expect that message.

The order total is the bottles only, for pickup and for maxim. The database calculates
the total, so the browser can never change it.

The `delivery_fee_php` column stays in the database. It holds 0 for every new order. It
keeps the value of any older order, and it is the one place to restore a charged fee
later. To charge a fee again, set the value in `brew_reserve_order` and apply a new
migration.

## Payment setup

Put the public GCash and GoTyme QR image URLs in `config.js`. The system stores each receipt in the private `brew-receipts` bucket.

The current payment path does not confirm payment automatically. Adam reviews each receipt after the system reserves the order.

Review each payment on the admin page:

1. Open the admin page and find the order under `orders`.
2. Open the receipt thumbnail to see the full image.
3. Press `mark verified` or `mark rejected`.
4. Press `cancel and restore stock` after a rejection, so the bottles return to the batch.

The Supabase Dashboard still works for the same review. The `brew_orders` table holds
`payment_status` and `receipt_path`.

## Project structure

- `index.html`: customer funnel and password-protected admin drawer
- `styles.css`: responsive brand and interface styles
- `config.js`: public mode, Supabase, payment QR, and social configuration
- `app.js`: stock, order, lookup, cancellation, map, and admin behavior
- `smoke-test.js`: business rule tests
- `browser-test.spec.js`: end-to-end and mobile layout tests
- `playwright.config.js`: the default phone viewport for the browser tests
- `assets/`: logo and local fonts
- `supabase/`: database and storage migrations
- `functions/api/orders.js`: live same-origin order API
- `wrangler.toml`: Cloudflare Pages configuration
- `dist/`: files published to Cloudflare Pages
- `plans/`: implementation plans for this project
- `BRIEF.md`: original prototype brief

## Production checks

- Create a test order from two browsers at the same time.
- Confirm that stock never becomes negative.
- Confirm that the receipt bucket stays private.
- Confirm that a wrong phone number cannot read or cancel an order.
- Confirm that the production origin is the only allowed browser origin.
- Confirm each QR code with a PHP 1 test before sales open.
