# Aquryu Brew Funnel Prototype

Build a polished, interactive frontend prototype for Adam's bottled cold brew pre-order funnel.

## Delivery

- Build a static artifact with `index.html`, `styles.css`, and `app.js`.
- Use only local assets except Leaflet and OpenStreetMap for the delivery map.
- Use localStorage for demo stock and order state.
- Add a small `README.md` with local run instructions and prototype limitations.
- Add a smoke test for core stock and cancellation logic if practical.
- This is a T2 working prototype. It is not the production Supabase implementation.

## Brand

- Main brand: `aquryu`.
- Working product line: `aquryu brew`.
- Logo: `assets/aquryu-dragon.jpg`.
- Logo meaning: a koi fish becomes a water dragon through pressure, ambition, and self-direction.
- Audience: Davao and Philippine mass market, with special appeal to engineering, architecture, and other ambitious students.
- Tone: punchy, direct, grounded, slightly aggressive, and never hostile.
- Working headline: `fuel the climb.`
- Supporting copy: `bottled cold brew for deadlines, long nights, and whatever comes next.`
- Use lowercase UI copy. Never use an em dash.
- Never use the word `fulfillment`.
- Use simple phrases such as `coffee is ready starting monday`, `delivery starts monday`, and `choose delivery or pickup`.

## Locked visual system

Match Adam's portfolio rather than inventing a new brand.

- Background: `#FAFBF7`.
- Surface: `#EEF1E7`.
- Border: `#DCE3D3`.
- Text: `#212C21`.
- Muted: `#66735F`.
- Accent: `#4F7A52`.
- Accent deep: `#3D5F40`.
- Dark loader background: `#10140D`.
- Loader highlight: `#7BB77E`.
- Heading font: local Sora 600 and 700.
- Body font: local Work Sans 400 and 500.
- Square corners, 1px borders, no generic gradients, no purple, no gamer or circuit-board styling.
- Use strong scale, asymmetric composition, precise whitespace, and restrained motion.
- Make the dragon loader memorable. It should fill or reveal before the store appears.
- Respect `prefers-reduced-motion`.

## Products and batch

- Two bottled products: `black` and `latte` as working names.
- Product names, prices, and bottle sizes are not final.
- Use clearly marked prototype prices: black PHP 95, latte PHP 110.
- Each flavor starts with 12 bottles.
- Show stock as `11 of 12 left`.
- Product quantities cannot exceed available stock.
- When the demo order completes, subtract stock immediately.
- Update all visible stock counts without a refresh.
- Keep the store accessible when sold out.
- Sold-out copy: `this batch is sold out.` and `the next batch drops monday.`
- Product information and social links remain visible when sold out.

## Primary customer flow

1. Dragon loading screen.
2. Homepage with batch status, campaign copy, stock, products, story, and social links.
3. Two actions: `pre-order` and `already ordered`.
4. Customer chooses black or latte quantities.
5. Customer enters full name and phone number.
6. Customer chooses Maxim delivery or pickup.
7. Pickup asks no address.
8. Maxim asks for complete address, landmark, delivery note, and a map pin.
9. Payment shows demo GCash and GoTyme QR placeholders. State clearly that they are prototypes.
10. Customer chooses a payment method and uploads a receipt.
11. Accept image selection up to 50 MB.
12. Compress compatible browser images toward 2 MB before storage in local demo state.
13. Show a receipt preview and upload feedback.
14. On submission, create a random order reference like `AQ-7K4P9M`.
15. Reserve stock immediately.
16. Show the confirmation page immediately. There is no customer-facing receipt review.

## Confirmation page

Show:

- `your pre-order is in.`
- Order reference with a copy button.
- Ordered products and quantities.
- Delivery or pickup choice.
- `coffee is ready starting monday` with a concrete demo date.
- The exact cancellation deadline.
- A clear instruction to save or screenshot the reference.
- Adam's short story about university coffee culture, engineering, and building a real system himself.
- The koi-to-dragon story.
- An optional Facebook group invitation for coffee updates, feedback, productivity, technology, electronics, automation, and responsible AI.
- Social actions for Facebook, Instagram, TikTok, and Threads.
- Use placeholders where an exact URL was not supplied. Do not invent live destinations.

Never show `payment confirmed`. Use `we saved your order and payment receipt`.

## Already ordered flow

- Require both order reference and phone number.
- Do not use the full name as the lookup key.
- Show the matching order summary.
- Allow cancellation within 72 hours, but never after the current batch closes.
- The earlier deadline applies.
- Show the exact cancellation time.
- On cancellation, restore the reserved bottles and update stock immediately.
- After the deadline, hide the cancel action and show `cancellation has closed for this order. message us if you need help.`

For demonstration, include one compact prototype control that can advance time or create an expired order state. Keep it visually separate from customer UI.

## Admin preview

Include a compact admin preview or drawer for demonstration.

Show:

- Orders.
- Product totals.
- Delivery and pickup groups.
- Receipt thumbnail where present.
- Order status.
- Manual cancel action.
- Stock restoration after admin cancellation.
- A reset-demo action.

Make it clear that production admin access will be private.

## Map

- Use Leaflet and OpenStreetMap only on the Maxim step.
- Default the map to Davao City.
- Let the customer tap or click to place a marker.
- Save latitude and longitude in the demo order.
- Show the required OpenStreetMap attribution.
- Provide a clear fallback message if the map cannot load.

## Interaction quality

- Mobile-first. Primary target is a 375px phone.
- Also work at 768px and 1280px.
- Use semantic HTML, visible labels, keyboard support, focus states, and 44px touch targets.
- Use one primary action per step.
- Give visible pending, success, failure, disabled, and sold-out states.
- Prevent double submission.
- Prevent overselling in the demo logic.
- Preserve entered data when moving backward between steps.
- Do not expose any real home address or payment information.
- Add an obvious `prototype` marker without weakening the design.

## Story copy direction

Adam is an Electronics and Communications Engineering graduate from Davao City.
Coffee was part of how he and his classmates handled university deadlines and long work nights.
He built this coffee funnel to prove that one person can build the product system and community around a real business.
The coffee leads. The systems and responsible AI community appear after the order.

## Final checks

- Open and visually inspect the artifact.
- Test the full pre-order path.
- Test stock subtraction.
- Test already-ordered lookup.
- Test customer cancellation and stock restoration.
- Test admin cancellation.
- Test sold-out state.
- Test mobile width.
- Remove em dashes from all user-facing copy.
