# Plan: aquryu brew dark theme and UI polish

**Created:** 2026-08-12
**Status:** Deployed as a live supplier preview. Real payment activation is pending.
**Requirement:** Apply the portfolio map palette, refine the brand copy, and polish the existing funnel without changing its business rules.

---

## Overview

### What this plan achieves

This plan gives the aquryu brew funnel the same dark visual key as the portfolio system map. It also improves the copy and removes small points of friction from the customer journey.

### Why this matters

The shared palette will make aquryu brew feel like part of one brand system. Clearer copy will present the drink as fuel for action and results.

---

## Current state

### Relevant existing structure

- `aquryu/aquryu-brew/index.html` contains the store, order flow, confirmation page, lookup flow, and admin drawer.
- `aquryu/aquryu-brew/styles.css` contains local fonts, color tokens, layouts, interaction states, and responsive rules.
- `aquryu/aquryu-brew/app.js` contains stock, receipt, lookup, cancellation, sold-out, map, and admin behavior.
- `aquryu/aquryu-brew/smoke-test.js` tests 33 business rules.
- `aquryu/aquryu-brew/dist/` contains the published Cloudflare Pages files.
- `aquryu/adam-portfolio/src/lib/styles/app.css` defines the authoritative portfolio map palette.

### Gaps or problems that this plan addresses

#### High impact

1. The store uses the light portfolio key. This conflicts with the requested system-map identity at `styles.css:38-52`.
2. The receipt step says that receipts receive a manual check at `index.html:277`. This message can imply a customer wait.
3. The public header exposes the prototype admin entry at `index.html:43-47`. A customer funnel should not present an admin action.
4. The fixed prototype controls can cover customer content on a phone at `styles.css:693-718`.

#### Medium impact

1. The hero copy uses “long nights” at `index.html:72`. This phrase limits the message to one work pattern.
2. The story uses the full degree name and omits Adam's current AI engineer role at `index.html:130` and `index.html:369`.
3. Several support labels use 10.5px to 13px text. The dark theme will make these labels harder to scan on a phone.
4. The standard OpenStreetMap tiles and Leaflet controls will look disconnected from the dark interface.
5. Social actions contain visible “soon” labels. These labels weaken the final conversion area when links are not ready.

#### Low impact

1. The hero separates the main actions from the stock panel on a phone. A compact stock cue near the button could improve purchase confidence.
2. The copy uses both “delivery starts monday” and “coffee is ready starting monday.” One phrase should appear throughout the funnel.
3. The prototype badge competes with the brand in the small phone header.

---

## Proposed changes

### Summary of changes

- Replace the light tokens with the exact portfolio map tokens.
- Keep the existing Sora and Work Sans files.
- Keep the square geometry, thin rules, and lowercase voice.
- Update the hero and story copy.
- Clarify that receipt review occurs in the background.
- Remove customer access to prototype and admin controls.
- Improve dark-theme contrast, mobile scanning, and form feedback.
- Preserve all order, stock, cancellation, and confirmation rules.
- Rebuild and publish the static artifact after approval.

### New files to create

No new product files are required.

| File path | Purpose |
| --- | --- |
| None | The current static structure supports this change. |

### Files to modify

| File path | Changes |
| --- | --- |
| `aquryu/aquryu-brew/index.html` | Update copy and remove public prototype controls. |
| `aquryu/aquryu-brew/styles.css` | Apply dark tokens and polish contrast, spacing, controls, and mobile states. |
| `aquryu/aquryu-brew/app.js` | Preserve behavior and adjust only hooks required by moved prototype controls. |
| `aquryu/aquryu-brew/smoke-test.js` | Add assertions only if a UI change affects a tested message or hook. |
| `aquryu/aquryu-brew/dist/index.html` | Replace through the build copy after verification. |
| `aquryu/aquryu-brew/dist/styles.css` | Replace through the build copy after verification. |
| `aquryu/aquryu-brew/dist/app.js` | Replace through the build copy after verification. |

### Files to delete

No files will be deleted.

---

## Design decisions

### Key decisions

1. **Use the exact map palette:** The portfolio already defines the correct aquryu dark key.
2. **Keep one theme:** The coffee site will use the dark key from start to finish.
3. **Keep the current structure:** The layout already works well on desktop and mobile.
4. **Use token changes first:** Most visual changes will stay inside the existing CSS token system.
5. **Preserve the green accent:** Green will mark actions, live stock, success, and keyboard focus.
6. **Keep the confirmation immediate:** The customer will never wait for receipt review.
7. **Move demo tools away from customers:** Prototype controls belong inside the admin area or behind a development flag.
8. **Keep performance stable:** The update will add no library, font, image, or blocking resource.

### Authoritative dark palette

| Role | Value |
| --- | --- |
| Page background | `#10140d` |
| Main panel | `#171d13` |
| Secondary panel | `#1f271b` |
| Hover panel | `#283328` |
| Border | `#2b3324` |
| Strong border | `#3a4633` |
| Main text | `#e7f4e3` |
| Muted text | `#9aa893` |
| Accent | `#7bb77e` |
| Accent hover | `#a3d2a3` |
| Text on accent | `#10140d` |

### Planned copy

Hero support line:

> bottled cold brew for deadlines, excellent results, and whatever comes next.

Home story:

> coffee was part of how my classmates and i handled university deadlines in davao. i am an electronics engineering graduate who now works as an ai engineer. i built this pre-order system myself, front to back, to prove that one person can build the product and the system around a real business.

Confirmation story:

> i am adam, an electronics engineering graduate who now works as an ai engineer. i built this pre-order system myself, front to back. this coffee is also proof that one person can build a product, its system, and the community around it.

Receipt step:

> send the exact total, then upload the screenshot. we save your pre-order right away and check the receipt in the background.

### Alternatives considered

- A black and neon-green redesign was rejected because it would create a third aquryu visual system.
- A theme switch was rejected because this store needs one focused identity.
- A new dark map tile provider was rejected because it would add another service and usage policy.
- A more aggressive slogan was not locked because “fuel the climb” already carries the brand idea.

### Open questions

1. Confirm whether the deployed prototype should retain a hidden admin shortcut for demonstrations.
2. Provide final Facebook, Instagram, TikTok, Threads, and group links before the production build.

---

## Step-by-step tasks

### Step 1: Capture the current baseline

Record the current visual and functional state before any change.

**Actions:**

- Save screenshots at 375px, 768px, and 1280px.
- Run `node --check app.js`.
- Run `node smoke-test.js`.
- Test one complete pre-order and cancellation flow.
- Record the current Cloudflare deployment URL.

**Affected files:**

- No files change in this step.

---

### Step 2: Apply the portfolio map palette

Replace the light store tokens with the exact map-mode tokens.

**Actions:**

- Update the root color tokens in `styles.css`.
- Replace the hardcoded light top-bar background with a dark transparent panel value.
- Replace remaining hardcoded light values with tokens.
- Keep the loader palette unchanged because it already matches the map key.
- Keep the logo plate dark and preserve its current blend behavior.
- Check all border and muted-text contrast levels.
- Keep danger states distinct without making red dominate the interface.

**Affected files:**

- `aquryu/aquryu-brew/styles.css`

---

### Step 3: Align the map and receipt surfaces

Make third-party and uploaded content sit cleanly inside the dark interface.

**Actions:**

- Style Leaflet controls with the existing dark tokens.
- Apply a restrained CSS filter to standard map tiles.
- Verify roads, labels, and the selected pin remain readable.
- Keep the map fallback visible when the tile service fails.
- Use a neutral dark plate behind receipt previews.
- Preserve each image's natural colors inside the preview.

**Affected files:**

- `aquryu/aquryu-brew/styles.css`

---

### Step 4: Update the main brand copy

Replace the narrow work-night message with an action and results message.

**Actions:**

- Apply “bottled cold brew for deadlines, excellent results, and whatever comes next.”
- Replace the degree description with “electronics engineering graduate.”
- Add Adam's current AI engineer role.
- Keep the story direct and short.
- Apply the same identity facts on the home and confirmation pages.
- Keep all copy lowercase.

**Affected files:**

- `aquryu/aquryu-brew/index.html`

---

### Step 5: Clarify receipt review and confirmation

Make the immediate order state clear at every step.

**Actions:**

- State that the site saves the pre-order immediately.
- State that receipt review occurs in the background.
- Keep “your pre-order is in” as the confirmation heading.
- Do not use “payment confirmed” before Adam reviews the receipt.
- Keep the reference code and screenshot instruction prominent.
- Keep the cancellation deadline next to the order summary.

**Affected files:**

- `aquryu/aquryu-brew/index.html`
- `aquryu/aquryu-brew/app.js`

---

### Step 6: Remove customer-facing prototype friction

Keep demonstration tools available without placing them in the customer journey.

**Actions:**

- Remove the public admin button from the customer header.
- Remove or hide the prototype badge in the customer view.
- Move the prototype clock and stock controls into the admin drawer.
- Keep a documented development shortcut for demonstrations.
- Do not expose any future production admin route without authentication.
- Confirm that the controls no longer cover mobile content.

**Affected files:**

- `aquryu/aquryu-brew/index.html`
- `aquryu/aquryu-brew/styles.css`
- `aquryu/aquryu-brew/app.js`

---

### Step 7: Polish mobile readability and interaction states

Improve scanning without changing the established visual hierarchy.

**Actions:**

- Keep form inputs at 16px or more to prevent iOS zoom.
- Raise important support text below 14px where space permits.
- Keep legal, attribution, and compact status text at accessible contrast.
- Keep every customer action at least 44px high.
- Verify focus, hover, active, disabled, error, success, and sold-out states.
- Keep the order total visible near the next action.
- Check long addresses, filenames, references, and dates for overflow.
- Keep the reference copy button easy to reach with one hand.

**Affected files:**

- `aquryu/aquryu-brew/styles.css`

---

### Step 8: Clean the social conversion area

Make the community path intentional after the coffee order.

**Actions:**

- Add only real social links.
- Hide unavailable networks instead of adding “soon.”
- Keep the Facebook group optional.
- Keep the coffee as the primary purpose.
- Verify each external link opens safely in a new tab.

**Affected files:**

- `aquryu/aquryu-brew/index.html`
- `aquryu/aquryu-brew/app.js`

---

### Step 9: Verify the complete customer journey

Test the final interface as a real customer would use it.

**Actions:**

- Test black, latte, and mixed orders.
- Confirm that stock decreases immediately.
- Confirm that a cancellation restores stock.
- Confirm that customer cancellation closes after 72 hours or batch close.
- Confirm that receipt upload leads directly to confirmation.
- Confirm that lookup requires the reference and phone number.
- Confirm that the sold-out site remains accessible.
- Test pickup and Maxim delivery with and without a map connection.
- Run the full smoke suite.
- Capture screenshots at 360px, 375px, 768px, and 1280px.
- Test keyboard navigation and reduced motion.
- Confirm that the console has no errors.

**Affected files:**

- `aquryu/aquryu-brew/smoke-test.js`

---

### Step 10: Rebuild and publish the artifact

Publish only after the visual and functional checks pass.

**Actions:**

- Copy the reviewed source files into `dist/`.
- Confirm that `dist/` contains no plans, screenshots, or test files.
- Deploy the new `dist/` files to the existing Cloudflare Pages project.
- Verify the production URL and each static asset.
- Test the live artifact on a physical phone.

**Affected files:**

- `aquryu/aquryu-brew/dist/index.html`
- `aquryu/aquryu-brew/dist/styles.css`
- `aquryu/aquryu-brew/dist/app.js`

---

## Connections and dependencies

### Files that reference this area

- `aquryu/aquryu-brew/index.html` loads `styles.css` and `app.js`.
- `aquryu/aquryu-brew/app.js` uses element IDs and data attributes from `index.html`.
- `aquryu/aquryu-brew/smoke-test.js` imports the pure business logic from `app.js`.
- The Cloudflare Pages project serves the files from `aquryu/aquryu-brew/dist/`.

### Updates required for consistency

- Keep home and confirmation identity copy consistent.
- Use one phrase for the Monday readiness message.
- Use the portfolio map palette as the only color source.
- Keep the published `dist/` files equal to the reviewed source files.

### Effects on existing workflows

- The customer order flow will not change.
- The 72-hour cancellation rule will not change.
- Stock calculations will not change.
- Receipt review will remain an admin background task.
- Prototype controls will move out of the customer view.
- Deployment will continue through the existing Cloudflare Pages project.

---

## Validation checklist

- [ ] The site uses the exact portfolio map palette.
- [ ] Main text, muted text, controls, and borders pass contrast checks.
- [ ] The hero copy uses the approved results-focused line.
- [ ] The story identifies Adam as an electronics engineering graduate and AI engineer.
- [ ] The receipt step states that review occurs in the background.
- [ ] The confirmation page appears immediately after a valid order.
- [ ] The public header contains no admin action.
- [ ] Prototype controls do not cover phone content.
- [ ] All customer tap targets measure at least 44px.
- [ ] The map remains readable and usable.
- [ ] All 33 existing smoke tests pass.
- [ ] New tests pass if the implementation adds them.
- [ ] The browser console has no errors.
- [ ] The page has no horizontal overflow at tested widths.
- [ ] The live Cloudflare URL returns a successful response.

---

## Success criteria

The implementation is complete when:

1. The store matches the portfolio map palette across every customer screen.
2. A phone customer can complete the pre-order without unclear receipt or admin states.
3. The copy presents coffee as fuel for action, deadlines, and results.
4. The home and confirmation stories state Adam's current identity correctly.
5. The existing order, stock, lookup, cancellation, and sold-out behavior still passes all tests.
6. The reviewed build replaces the current Cloudflare Pages artifact.

---

## Notes

- This implementation adds a Supabase production path and keeps demo mode available.
- GCash and GoTyme use QR receipt review until Adam selects an automated payment provider.
- Maxim remains a delivery method. This implementation does not call a Maxim API.
- Live admin work remains pending. The live customer API exposes no admin action.

## Implementation notes

**Date:** 2026-08-12

- Applied the exact portfolio map palette and kept the local Sora and Work Sans fonts.
- Updated the hero, story, receipt, confirmation, and environment copy.
- Removed public admin and prototype controls.
- Kept the demo admin behind `Ctrl+Shift+A`.
- Added a Supabase schema, private receipt bucket, and one Edge Function.
- Added atomic shared-stock reservation and cancellation functions.
- Added a public configuration file for live mode, payment QR images, and social links.
- Added six Playwright browser tests and kept all 33 business tests.
- Tested the migration on clean PostgreSQL 17.
- Rebuilt the local `dist/` bundle after the checks passed.

The supplier preview now uses the production Supabase project and Cloudflare Pages.
Real payment activation still requires public QR images and final account details.
