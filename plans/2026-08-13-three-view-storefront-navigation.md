# Plan: Mobile-first three-view aquryu brew storefront

**Created:** 2026-08-13
**Status:** Implemented on 2026-08-15. Deployment is still open.
**Requirement:** Replace the long storefront with focused order, bottles, and about views, with mobile as the primary design target.

---

## Overview

### What this plan achieves

This plan replaces the long home page with three focused views: `order`, `bottles`, and `about`. The order view presents the offer above the phone fold, while the other views hold product and founder details.

The redesign keeps the current pre-order, lookup, stock, payment, cancellation, and admin behavior. It adds no framework, runtime dependency, database change, or API change.

### Why this matters

Most customers will open this store on a phone. They must understand the offer, live stock, price, and next action before they decide to scroll.

The two-product range is part of the product position. The interface must make black and latte feel intentional, plain, powerful, drinkable, and good.

---

## Current state

### Relevant existing structure

- `index.html` contains one long home view plus separate pre-order, confirmation, and lookup views.
- The home view contains the hero, stock panel, product cards, four-step guide, story, and social links.
- `app.js` already hides inactive views through `show()`.
- `app.js` renders live product data and stock from one product collection.
- `styles.css` uses the approved dark portfolio palette and local fonts.
- `config.js` holds payment and social URLs.
- `browser-test.spec.js` tests ordering, lookup, cancellation, admin, and responsive overflow.
- The portfolio uses a visible mode control between its site and map views.
- The portfolio later added an inline map invitation because visitors missed the top control.

### Gaps or problems that this plan addresses

1. The current home page is too long and too wordy.
2. Product choice appears below the first phone screen.
3. The four-step guide repeats the order wizard.
4. The founder story appears as a long paragraph.
5. The current top-level view name conflicts with the order wizard name.
6. The current product card cannot support two readable columns at 320 pixels.
7. The current end-to-end browser test uses a desktop viewport by default.
8. The current layout does not account for phone safe areas.
9. Several render paths require exact DOM nodes and have no null guard.

---

## Proposed changes

### Summary of changes

- Add three topbar destinations: `order`, `bottles`, and `about`.
- Keep `order` as the default destination.
- Reduce the order view to the offer, live stock, price, two actions, and one trust line.
- Add an inline `see both bottles` invitation.
- Present black on the left and latte on the right.
- Use compact product cards as the mobile source layout.
- Replace the story paragraph with one vertical transit-route timeline.
- Use four visible timeline stops and one CSS route-fill animation.
- Use public hashes only for stable public views.
- Preserve the existing business rules and data services.
- Make 320 and 375 pixels the primary design and test widths.

### Target information architecture

```text
aquryu brew
├── order                    default compact landing view
│   ├── pre-order            private four-step wizard state
│   └── already ordered      public lookup and cancellation view
├── bottles                  black left, latte right
└── about                    vertical route-line timeline and group action
```

### Implementation phases

#### Phase A: Commerce views

Phase A ships the navigation, compact order view, bottles view, routing, and mobile checks. It does not wait for personal timeline wording or the Facebook group URL.

#### Phase B: About view

Phase B ships the timeline with the exact fallback copy in this plan. The group action stays hidden until `facebookGroup` contains a URL.

Phase A and Phase B are checkpoints inside one implementation. Execute both phases in the same task unless Adam explicitly limits the scope.

### Nodes that `render()` requires

The implementation must preserve these nodes or guard each write before removal.

| Node | Current code | Required treatment |
| --- | --- | --- |
| `#fact-ready` | `app.js` ready-date render | Keep the node or add a null guard. |
| `#environment-label` | `app.js` environment render | Move it into a compact location or add a null guard. |
| `#prod-grid` | `app.js` product render | Move the node and keep its ID. |
| `#stat-left` | `app.js` total stock render | Keep it inside the compact stock line. |
| `.bigstat i` | `app.js` total-capacity render | Replace the selector or add a null guard. |
| `#stat-rows` | `app.js` product stock render | Keep it inside the compact stock area. |
| `#facebook-group-link` | current confirmation view | Replace the single ID with `[data-group-link]`. |

### View specifications

#### 1. Order view

The order view is the default state after the loader. It uses this content order:

1. The live batch state.
2. The `fuel the climb.` headline.
3. The short support line: `bottled cold brew for whatever comes next.`
4. A compact live stock line with the total, black, and latte values.
5. A compact live price line for black and latte.
6. The `pre-order` primary button.
7. The `already ordered` secondary button.
8. One short operational trust line.
9. An inline `see both bottles` link.

The trust line must describe pickup, Maxim, and current payment availability. It must not claim that real payments work while the supplier preview disables them.

The order view does not show full product descriptions, the four-step guide, the long story, social links, or a large footer.

The `pre-order` button stays before `already ordered` in source order. At 320 pixels, the buttons can stack and keep the purchase action first.

#### Mobile fold criteria

The layout uses content size, not a fixed-height container. Text zoom and short screens can scroll without content clipping.

| Target | Required content above the fold |
| --- | --- |
| 320 by 568 | Batch state, headline, live stock, live prices, and `pre-order`. |
| 375 by 650 | The 320 content plus `already ordered`. |
| 375 by 800 | The complete order view with no page scroll at default zoom. |

The fold checks include the phone safe-area inset. The 375 by 650 check is the main real-phone criterion.

#### 2. Bottles view

The bottles view contains exactly two equal product cards. Black stays left and latte stays right at normal phone widths.

Each card shows:

- The product image.
- The product name.
- The live price.
- The bottle size.
- The live product stock.
- One short taste line.
- One full-width order button.

The visible button label is `order`. A visually hidden product name makes the accessible name `order black` or `order latte`.

The button selects one available bottle and opens the current quantity step. The customer can change both quantities there.

The base grid uses an intrinsic, text-aware rule:

```css
grid-template-columns: repeat(auto-fit, minmax(min(9em, 100%), 1fr));
```

This rule keeps the cards side by side when readable. It stacks them when text zoom or a narrow viewport makes two columns unsafe.

The compact card variant uses smaller padding, a smaller title, and a vertical name-price block. It does not reuse the current desktop-sized card unchanged.

The product view adds no carousel, flavor badge, third product, or promotional section.

#### 3. About view

The about view uses one vertical transit route at all widths. Desktop adds space but does not introduce another layout.

The route contains four visible semantic list items. No stop acts as a button, and no active-detail panel exists.

Provisional stops:

1. `2021` starts the university and electronics engineering period.
2. `2024` completes the degree and the IoT project period.
3. `2025` starts the Master's period in Taiwan.
4. `2026` covers the current AI engineer work and aquryu brew.

Each stop contains one title and no more than two short sentences. The final stop contains a `request to join the facebook group` action when the URL exists.

One green line fills from top to bottom with `transform: scaleY()`. The animation uses CSS only and runs inside `prefers-reduced-motion: no-preference`.

Reduced-motion mode shows the completed line immediately. The animation must start after the loader and replay when the visitor returns to the about view.

The group link uses a `[data-group-link]` collection. This supports the about and confirmation views without duplicate IDs.

### Navigation and routing behavior

- Use anchors for the three stable destinations.
- Use `#order`, `#bottles`, and `#about` for the top-level views.
- Keep `#lookup` as a stable public task destination.
- Do not expose the pre-order wizard or confirmation view as reloadable hashes.
- Use one same-URL history entry for the wizard. Replace that entry with confirmation state after a successful order.
- Rename `view-home` to `view-order`.
- Rename the current `view-order` wizard to `view-preorder`.
- Let one `hashchange` handler call `show()`.
- Use `aria-current="page"` on the active anchor.
- Add a 2px underline as a non-color active cue.
- Give each public view heading `tabindex="-1"` for focus restoration.
- Preserve the order draft when the visitor opens another public view.

The topbar contains the brand and all three navigation labels in one row. Below 375 pixels, the brand name hides and the dragon mark keeps an `aria-label="aquryu brew"`.

All navigation labels remain visible at 320 pixels. Each anchor has a minimum 44px touch target.

### Mobile-first layout rules

- Write base styles for 320 to 375 pixels.
- Add desktop styles only through `min-width` enhancements.
- Use no fixed height for a customer view.
- Use no inner scroll container for a public phone view.
- Keep all new customer labels at 12px or larger.
- Keep all form controls at 16px or larger.
- Keep all customer touch targets at 44px or larger.
- Include all four `safe-area-inset-*` values where relevant.
- Add the top inset to the sticky header.
- Add horizontal insets to the shared wrapper.
- Add the bottom inset to toast placement.
- Preserve user text zoom and layout reflow.

### Copy reduction rules

- Use one idea in each visible text block.
- Use no more than two visual lines for the support text at 320 pixels.
- Limit each product to one taste sentence.
- Limit each timeline stop to two short sentences.
- Put each order instruction inside the relevant wizard step.
- Remove the four-step public guide.
- Keep all public copy lowercase.
- Do not add flavor language that makes the catalog feel complex.

### New files to create

No new runtime file is required.

| File path | Purpose |
| --- | --- |
| None | The current static application supports the planned views. |

### Files to modify

| File path | Changes |
| --- | --- |
| `index.html` | Add the navigation, split the public views, rename views, and add the timeline. |
| `styles.css` | Add mobile layouts, compact cards, safe areas, route animation, and desktop enhancements. |
| `app.js` | Update routing, product selection, required-node handling, and group links. |
| `config.js` | Keep the Facebook group URL as configured public data. |
| `browser-test.spec.js` | Make phone tests primary and add routing, fold, and reflow checks. |
| `smoke-test.js` | Add pure tests only if business logic changes. |
| `qa-notes.md` | Record the approved view structure and recurring mobile checks. |
| `README.md` | Describe the new public information architecture. |
| `dist/*` | Replace through `npm run build` after source verification. |

### Files to delete

No source file will be deleted.

The implementation removes the old `how it works` markup. It replaces the old story and social sections with the about view.

---

## Design decisions

### Key decisions

1. **Use three public views:** The split separates purchase, product, and founder information.
2. **Keep order as the default:** The business action remains the first visible state.
3. **Use anchors:** Stable destinations receive browser history and direct links without a custom router.
4. **Keep every navigation label on phones:** Navigation has more value than the full brand name at 320 pixels.
5. **Add an inline bottles invitation:** The portfolio proved that a top control alone can hide secondary content.
6. **Keep both order actions visible:** New and returning customers have different immediate tasks.
7. **Add prices to the first view:** Price is essential for a low-cost purchase decision.
8. **Replace the stock card with a stock line:** Live stock stays visible without consuming the phone screen.
9. **Use an intrinsic bottle grid:** The layout responds to text size and available width.
10. **Use one static route timeline:** A CSS fill preserves the requested experience without a JavaScript widget.
11. **Keep only stable public hashes:** Reloads must not open an empty wizard or confirmation state.
12. **Keep the current static stack:** The redesign does not justify a framework or dependency change.
13. **Keep two products:** No carousel, third flavor, or product expansion enters this plan.
14. **Use a normal Facebook link:** The first release does not connect a Facebook account or automate group approval.
15. **Keep all business rules:** Stock, orders, receipts, payment review, cancellation, and admin behavior stay unchanged.

### Considered alternatives

#### Keep one shorter page

This option would reduce words but retain the scroll and hierarchy problem.

#### Copy the portfolio control exactly

The portfolio hides its control labels on phones. Visitors also missed that control until the hero added an invitation.

#### Use a draggable three-position slider

A three-position drag control hides destination boundaries and adds keyboard complexity.

#### Use navigation buttons with manual hash writes

This option recreates anchor behavior and can call the view handler twice.

#### Use separate HTML pages

This option duplicates the application shell and makes order-draft restoration harder.

#### Force two bottle columns at every width

This option fails under text zoom and very narrow screens. The intrinsic grid keeps two columns only when readable.

#### Use a product carousel

This option hides one of only two products and prevents direct comparison.

#### Use an interactive timeline widget

This option adds active state, keyboard rules, JavaScript, and tests without more useful content.

#### Remove the timeline from the first release

This option conflicts with the requested about experience. Phase B keeps it while Phase A remains unblocked.

#### Automate Facebook group approval

This option adds account access, policy dependencies, and failure states before the funnel proves that it needs them.

### Open questions

No question blocks implementation.

- Use the timeline copy in this plan until Adam supplies a correction.
- Keep the Facebook group block hidden until `facebookGroup` contains a URL.
- Use the dragon image as the product-image fallback until product photography exists.

### Execution contract

This section is normative. An implementation agent must follow it without inventing another structure, label, route, state, or breakpoint.

#### Exact public copy

Use these strings exactly. Dynamic dates, prices, and stock values remain dynamic.

| Location | State | Exact copy |
| --- | --- | --- |
| Navigation | all | `order`, `bottles`, `about` |
| Order headline | all | `fuel the climb.` |
| Order support line | all | `bottled cold brew for whatever comes next.` |
| Stock heading | loading | `checking this batch` |
| Stock heading | ready | `<total> left in batch 01` |
| Stock item | ready | `black <count>`, `latte <count>` |
| Price line | ready | `black PHP <price> / latte PHP <price>` |
| Primary action | open | `pre-order` |
| Primary action | loading | `checking stock` |
| Primary action | sold out | `sold out` |
| Primary action | closed | `this batch has closed` |
| Secondary action | all | `already ordered` |
| Trust line | demo | `choose pickup or maxim. live payments are off in this preview.` |
| Trust line | live without both QR URLs | `choose pickup or maxim. live payments are not open yet.` |
| Trust line | live with both QR URLs | `choose pickup or maxim. pay by gcash or gotyme.` |
| Bottles invitation | all | `see both bottles` |
| Bottles heading | all | `two bottles. one strong batch.` |
| Bottles support | all | `pick the one you want. change the quantity before checkout.` |
| Product action | available | visible `order`, accessible `order <product>` |
| Product action | unavailable | `sold out` |
| About eyebrow | all | `from circuits to cold brew` |
| About heading | all | `built through the climb.` |
| About support | all | `the route from electronics to ai, and then to a bottle built from the ground up.` |
| Group heading | configured | `want to follow the build?` |
| Group support | configured | `request to join the facebook group for batch updates, feedback, and the systems behind aquryu.` |
| Group action | configured | `request to join` |
| Back action | wizard, confirmation, lookup | `back to the store` |

Keep the current sold-out note strings from `render()`:

- `this batch is sold out.`
- `this batch has closed.`
- `the next batch drops monday.`

#### Exact timeline copy

Use all four stops. Do not add a fifth stop or a separate biography paragraph.

| Year | Title | Body |
| --- | --- | --- |
| `2021` | `electronics engineering` | `i started electronics engineering in davao and learned by building circuits and systems.` |
| `2024` | `iot in the real world` | `i focused on connected devices and finished the degree with projects that had to work outside the classroom.` |
| `2025` | `ic design in taiwan` | `i took a master's in taiwan for ic design. i moved back to davao to build work with more immediate impact.` |
| `2026` | `building the full system` | `i work as an ai engineer at a b2b saas startup. aquryu brew brings the product, software, and community into one build.` |

Adam corrected this stop on 2026-08-15. The wording states the subject and the return
to Davao. It does not claim completion of the degree.

#### Exact DOM contract

Use this source order inside `<body>`:

1. `#boot`.
2. `#topbar`.
3. `#app` with all `.view` elements.
4. `.foot`.
5. `#admin` and `#toasts` in their current relative order.

Use this topbar structure:

```html
<header class="topbar" id="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="#order" aria-label="aquryu brew">
      <img class="brand-mark" src="assets/aquryu-dragon.jpg" alt="">
      <span class="brand-name" aria-hidden="true">aquryu <b>brew</b></span>
    </a>
    <nav class="store-nav" aria-label="store sections">
      <a class="store-nav-link" href="#order" data-public-route="order">order</a>
      <a class="store-nav-link" href="#bottles" data-public-route="bottles">bottles</a>
      <a class="store-nav-link" href="#about" data-public-route="about">about</a>
    </nav>
  </div>
</header>
```

Use these public view shells:

```html
<section class="view public-view" id="view-order" data-public-view="order" aria-labelledby="order-home-h">
<section class="view public-view" id="view-bottles" data-public-view="bottles" aria-labelledby="bottles-h" hidden>
<section class="view public-view" id="view-about" data-public-view="about" aria-labelledby="about-h" hidden>
<section class="view" id="view-lookup" aria-labelledby="lookup-h" hidden>
```

Use these private view shells:

```html
<section class="view" id="view-preorder" aria-labelledby="preorder-title" hidden>
<section class="view" id="view-confirm" aria-labelledby="confirm-h" hidden>
```

Use `tabindex="-1"` on `#order-home-h`, `#bottles-h`, `#about-h`, `#preorder-title`, `#confirm-h`, and `#lookup-h`.

Use this order-view hierarchy inside `.order-hero > .wrap`:

1. `.batchline` with the current `#batch-dot`, `#batch-status`, and `#batch-close-line`.
2. `h1#order-home-h`.
3. `p.order-lede`.
4. `div.order-stock` with `aria-live="polite"` and `aria-label="live batch stock"`.
5. `p.order-prices#order-prices` with `aria-live="polite"`.
6. `.cta-row` with `#cta-preorder` first and the `#lookup` anchor second.
7. `#soldout-note`.
8. `p.order-trust#order-trust`.
9. `a.bottles-invite[href="#bottles"]`.
10. Keep `#fact-ready` as visually compact text inside `.order-trust-meta`.
11. Keep `#environment-label` in `.foot`, but guard it in JavaScript.

Use this stock markup:

```html
<div class="order-stock" aria-live="polite" aria-label="live batch stock">
  <p class="order-stock-total"><strong id="stat-left">24</strong><span id="stat-capacity"> / 24 left in batch 01</span></p>
  <ul class="order-stock-items" id="stat-rows"></ul>
</div>
```

Remove the `.bigstat` dependency. Update `render()` to write `#stat-capacity` directly.

Use this bottles-view hierarchy:

1. `.public-view-inner > .wrap`.
2. `p.eyebrow` with `bottles`.
3. `h2#bottles-h`.
4. `p.view-support`.
5. `div#prod-grid.prod-grid`.
6. `p#catalog-note.fineprint`.

Each generated product card uses this exact hierarchy:

```html
<article class="pcard pcard--store" data-pcard="<id>">
  <div class="pcard-media">
    <img ...>
  </div>
  <div class="pcard-top">
    <h3><name></h3>
    <span class="price" data-price-text="<id>">PHP <price></span>
  </div>
  <p class="pcard-blurb"><blurb></p>
  <div class="pcard-meta">
    <span class="stocktag" data-stock-text="<id>"><stock></span>
    <span class="sizetag"><size></span>
  </div>
  <button class="btn pcard-order" type="button" data-action="start-product-order" data-product-id="<id>">
    order<span class="vh"> <name></span>
  </button>
</article>
```

Always render `.pcard-media`. Use the product URL when present. Use `assets/aquryu-dragon.jpg` when absent or when the product image emits `error`. The fallback alt is `aquryu brew dragon mark`. Do not remove the media node after an error.

Use this about-view hierarchy:

1. `.public-view-inner > .wrap.about-wrap`.
2. `p.eyebrow`.
3. `h2#about-h`.
4. `p.view-support`.
5. `ol.route-list` with `aria-label="adam's route to aquryu brew"`.
6. `.route-track[aria-hidden="true"]` with child `.route-fill`.
7. Four `li.route-stop` elements in chronological order.
8. Optional `.group-cta[data-group-block]` after the list.
9. The group anchor uses `data-group-link`, `target="_blank"`, and `rel="noopener"`.

Keep the existing confirmation story and group copy. Replace its `#facebook-group-link` with `data-group-link`. Add `data-group-block` to its `.grouprow`.

#### Selector and view rename map

Apply every row in this table.

| Current | Final | Required updates |
| --- | --- | --- |
| `view-home` | `view-order` | HTML, route table, initial view, tests. |
| `view-order` | `view-preorder` | HTML, `startOrder()`, error clearing, tests. |
| `#order-title` | `#preorder-title` | HTML `aria-labelledby`, heading focus. |
| `show('home')` | `showPublic('order')` | Demo reset and every old return path. |
| `show('order')` | `showPrivate('preorder')` | `startOrder()` only. |
| `show('confirm', '#confirm-h')` | confirmation history replacement plus `showPrivate('confirm')` | `showConfirmation()`. |
| `data-nav="home"` | `href="#order"` for public returns | Brand, wizard back, confirmation back, lookup back. |
| `data-nav="lookup"` | `href="#lookup" data-public-route="lookup"` | Order action and route handler. |
| `#products` | remove | The bottles view replaces the in-page section. |
| `#how` | remove | Wizard steps hold the instructions. |
| `#story` | remove | The about view replaces it. |
| `#follow` | remove | Configured social links remain on confirmation only. |
| `.hero` | `.order-hero` | Limit compact styles to the order landing view. |
| `.hero-grid`, `.hero-l`, `.hero-r` | remove | Use one compact column. |
| `.statbox` | `.order-stock` | Preserve `#stat-left` and `#stat-rows`. |
| `.bigstat i` | `#stat-capacity` | Update `render()` selector. |
| `.factlist` | remove | Keep only `#fact-ready` in compact metadata. |
| `#view-order, #view-confirm, #view-lookup` CSS group | `#view-preorder, #view-confirm, #view-lookup` | Preserve private-view padding without affecting the public order view. |
| `#facebook-group-link` | `[data-group-link]` | `renderStatic()` loops through all links. |
| `.grouprow` lookup | `[data-group-block]` | Hide every group block when unconfigured. |
| product image error removal | fallback source swap | Keep media height stable. |

Search for each current selector with `rg` before editing. Search again after editing. No obsolete route or removed-section selector can remain in source or tests.

#### Routing state machine

Use one `routeState` object:

```js
var routeState = { kind: 'public', view: 'order' };
```

Valid public routes are `order`, `bottles`, `about`, and `lookup`. Any missing or unknown hash resolves to `order`.

Implement these functions:

```js
function routeFromHash()
function showPublic(view, options)
function showPrivate(view, options)
function syncPublicNav(view)
function enterPublicFromLocation(options)
```

Rules:

1. Initial load ignores persisted `history.state` and derives only from `location.hash`.
2. Initial `#order`, `#bottles`, `#about`, or `#lookup` shows that public view without focus movement.
3. Initial empty or unknown hash calls `history.replaceState(null, '', '#order')` and shows order.
4. A public anchor uses native hash navigation. Do not prevent its default click when the hash changes.
5. `hashchange` calls `enterPublicFromLocation({ focus: true })` once.
6. If a public anchor points to the current hash while a private view is open, intercept only that click and show the public view.
7. Entering lookup clears `#lookup-result`, `lookupRef`, and lookup errors.
8. `showPublic()` hides all views, shows one public view, updates `routeState`, updates `aria-current`, and scrolls to the top.
9. `showPrivate()` hides all views, shows `view-preorder` or `view-confirm`, clears all `aria-current` attributes, and scrolls to the top.
10. Starting a pre-order calls `history.pushState({ privateView: 'preorder' }, '', location.href)` before `showPrivate('preorder')`.
11. Product-card order actions use the same private entry rule.
12. Confirmation calls `history.replaceState({ privateView: 'confirm' }, '', location.href)` before `showPrivate('confirm')`.
13. `popstate` shows a private view only when the event state contains a valid `privateView` during the same page session.
14. Otherwise, `popstate` derives the public view from the hash.
15. A reload always ignores private history state and opens the public view represented by the hash.
16. A wizard or confirmation `back to the store` control calls `history.back()` when a private entry exists.
17. If no private entry exists, it replaces the hash with `#order` and shows order.
18. The brand always targets `#order`.
19. The topbar stays visible on public and private customer views.
20. The admin query parameter behavior remains unchanged.

Do not change the URL for wizard steps. Do not add `#preorder`, `#confirm`, or step hashes.

Initialization order is exact:

1. Call `renderStatic()`.
2. Call `bind()`.
3. Call `render()`.
4. Initialize step 1 without focus or scrolling.
5. Derive and show the public route from the hash without focus movement.
6. Call `runBoot()`.
7. Start the live catalog request.
8. Open the admin drawer when `?admin=1` exists.

Extend `goStep()` with `opts.focus !== false`. The initialization call passes `{ skipValidation: true, focus: false }`. Customer step changes keep the current focus behavior.

#### Product preselection contract

Implement `startProductOrder(productId)` without changing the business-module exports.

1. Reject an unknown product ID with no state change and the toast `that bottle is not available.`.
2. If the batch is loading, sold out, or closed, reuse the current `startOrder()` failure behavior.
3. Read current stock before any draft change.
4. If the selected product has zero stock, show `<product> is sold out.` and do not open the wizard.
5. Preserve every draft field and every existing quantity.
6. Set the selected quantity to `1` only when its current quantity is `0`.
7. Keep a selected quantity above `0` unchanged.
8. Clamp all quantities to current stock through the existing `render()` loop.
9. Enter the wizard at step 1 with validation skipped.
10. Focus `#s1-h` through `goStep(1)`.

The general `pre-order` button never adds a product. It opens the existing draft unchanged.

#### Group-link contract

`renderStatic()` reads `config.socials.facebookGroup` once per render.

- If the trimmed value is empty, hide every `[data-group-block]` and keep every `[data-group-link]` hidden.
- If the value exists, assign it to every `[data-group-link]`, unhide each link, and unhide each block.
- Do not validate membership, collect a request form, call Facebook, or add an API.
- Keep the group URL out of the timeline copy.

#### State and failure contract

| State | Order view | Bottles view |
| --- | --- | --- |
| Demo ready | Demo stock and prices appear immediately. | Both cards and actions appear. |
| Live loading | Stock says `checking this batch`. Prices show configured fallback prices. Primary and product actions are disabled. | Cards render with fallback data and disabled actions. |
| Live ready | Remote stock, prices, text, and images replace fallback data. | All card values update without reload. |
| Live catalog failure | Keep actions disabled. Show toast from the existing catalog failure path. Show `this batch is unavailable right now.` in the stock line. | Keep cards visible and actions disabled. |
| One product sold out | Total remains live. Its stock text turns red. | Its card stays visible and its action reads `sold out`. The other action works. |
| Entire batch sold out | Primary action reads `sold out`. Sold-out note appears. | Both actions read `sold out`. |
| Batch closed | Primary action reads `this batch has closed`. Closed note appears. | All product actions are disabled and read `batch closed`. |
| Missing product image | Dragon fallback stays inside the same media box. | No layout shift occurs. |
| Missing group URL | No group block appears. | No empty link or `soon` label appears. |
| Missing social URL | Existing confirmation renderer hides that action. | No public bottles social block exists. |

Add `remoteFailed` beside `remoteReady`. Set it when the initial live catalog request fails. Do not infer failure from zero stock.

While `liveMode && !remoteReady && !remoteFailed`, `render()` treats the catalog as loading before it evaluates sold-out state. While `remoteFailed`, it treats the store as unavailable. Only a successful catalog snapshot can classify a live batch as open, sold out, or closed.

#### Exact CSS contract

Use the current design tokens. Add no new color value.

Base mobile rules:

```css
.wrap {
  padding-left: calc(var(--gutter) + env(safe-area-inset-left));
  padding-right: calc(var(--gutter) + env(safe-area-inset-right));
}
.topbar { padding-top: env(safe-area-inset-top); }
.topbar-in { min-height: 58px; gap: 8px; }
.store-nav { display: flex; align-items: stretch; margin-left: auto; }
.store-nav-link {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 44px; padding: 0 7px; position: relative;
  color: var(--muted); font-size: 12px; text-decoration: none;
}
.store-nav-link[aria-current="page"] { color: var(--accent); }
.store-nav-link[aria-current="page"]::after {
  content: ""; position: absolute; left: 7px; right: 7px; bottom: 5px;
  height: 2px; background: var(--accent);
}
@media (max-width: 374px) { .brand-name { display: none; } }
.order-hero { padding: 24px 0; }
.order-hero .batchline { margin-bottom: 18px; gap: 8px; }
.order-hero h1 { font-size: clamp(42px, 13vw, 56px); }
.order-lede { margin: 12px 0 16px; max-width: 30ch; color: var(--muted); }
.order-stock { padding: 10px 12px; border: 1px solid var(--border-strong); background: var(--surface); }
.order-stock-total { display: flex; align-items: baseline; gap: 4px; }
.order-stock-total strong { font: 700 28px/1 var(--font-head); }
.order-stock-items { display: flex; gap: 12px; list-style: none; margin-top: 8px; }
.order-stock-items li { font-size: 12px; }
.order-prices { margin-top: 10px; font-size: 13px; color: var(--muted); }
.order-hero .cta-row { margin-top: 14px; }
.order-trust, .order-trust-meta, .bottles-invite { font-size: 12px; }
.order-trust { margin-top: 12px; color: var(--muted); }
.order-trust-meta { margin-top: 4px; color: var(--muted); }
.bottles-invite { display: inline-flex; min-height: 44px; align-items: center; margin-top: 4px; color: var(--accent); }
.public-view-inner { padding: 28px 0 48px; }
.eyebrow { margin-bottom: 8px; color: var(--accent); font-size: 12px; letter-spacing: .08em; text-transform: lowercase; }
.view-support { margin: 10px 0 22px; color: var(--muted); max-width: 42ch; }
.prod-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9em, 100%), 1fr)); gap: 12px; }
.pcard--store { padding: 12px; gap: 10px; min-width: 0; }
.pcard--store .pcard-media { margin: -12px -12px 0; aspect-ratio: 16 / 10; }
.pcard--store .pcard-top { flex-direction: column; gap: 2px; }
.pcard--store h3 { font-size: 18px; }
.pcard--store .price { font-size: 16px; }
.pcard--store .pcard-blurb { font-size: 13px; line-height: 1.45; }
.pcard-meta { display: flex; flex-direction: column; gap: 4px; margin-top: auto; }
.pcard-order { width: 100%; min-height: 44px; padding: 10px; }
.route-list { position: relative; list-style: none; padding-left: 34px; }
.route-track, .route-fill { position: absolute; left: 8px; top: 8px; bottom: 8px; width: 2px; }
.route-track { background: var(--border-strong); }
.route-fill { background: var(--accent); transform: scaleY(1); transform-origin: top; }
.route-stop { position: relative; padding: 0 0 30px; }
.route-stop:last-child { padding-bottom: 0; }
.route-stop::before { content: ""; position: absolute; left: -31px; top: 7px; width: 10px; height: 10px; background: var(--surface); border: 2px solid var(--accent); }
.route-year { color: var(--accent); font-size: 12px; letter-spacing: .08em; }
.route-stop h3 { margin-top: 3px; font-size: 18px; }
.route-stop p { margin-top: 6px; color: var(--muted); max-width: 42ch; }
.group-cta { margin-top: 28px; padding: 16px; border: 1px solid var(--border-strong); }
.toasts { bottom: calc(18px + env(safe-area-inset-bottom)); }
.foot { padding: 12px 0 calc(12px + env(safe-area-inset-bottom)); }
.vh { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
```

Use this animation exactly:

```css
@media (prefers-reduced-motion: no-preference) {
  #view-about.is-entering .route-fill { animation: route-fill 700ms cubic-bezier(.2,.8,.2,1) both; }
  @keyframes route-fill { from { transform: scaleY(0); } to { transform: scaleY(1); } }
}
```

`showPublic('about')` removes `is-entering`, forces one layout read, and adds it again after the loader no longer exists. Other views remove the class. Reduced motion keeps the base `scaleY(1)` result.

Desktop enhancements start at `760px`:

```css
@media (min-width: 760px) {
  .store-nav-link { padding-inline: 14px; font-size: 13px; }
  .order-hero { padding: 48px 0; }
  .order-hero .wrap { max-width: 880px; }
  .order-hero h1 { font-size: clamp(64px, 8vw, 92px); }
  .order-stock { display: flex; justify-content: space-between; align-items: center; }
  .order-stock-items { margin-top: 0; }
  .public-view-inner { padding: 64px 0 80px; }
  .pcard--store { padding: 20px; gap: 14px; }
  .pcard--store .pcard-media { margin: -20px -20px 0; }
  .pcard--store .pcard-top { flex-direction: row; gap: 12px; }
  .pcard--store h3 { font-size: 26px; }
  .pcard--store .price { font-size: 20px; }
  .pcard-meta { flex-direction: row; justify-content: space-between; align-items: center; }
  .about-wrap { max-width: 820px; }
  .route-list { padding-left: 48px; }
  .route-stop { padding-bottom: 42px; }
}
```

Do not use `height: 100vh`, `100svh`, or `100dvh` on a public view. Do not add an overflow container.

#### Exact test contract

Set this default:

```js
test.use({ reducedMotion: 'reduce', viewport: { width: 375, height: 800 } });
```

Keep all current business tests. Rename selectors only where the DOM contract requires it.

Add or replace these browser tests:

1. `mobile customer can order, find, and cancel a pickup order`
   - Run the current complete flow at the default viewport.
   - Assert no `pageerror`.
2. `public routes support direct load and browser history`
   - Load `#order`.
   - Click bottles, then about.
   - Assert the visible view and `aria-current` after each action.
   - Use Back twice and Forward twice.
   - Assert the correct view after each action.
3. `unknown hash returns to order`
   - Load `#unknown`.
   - Assert `#view-order` is visible and the hash becomes `#order`.
4. `private order state is not restored by reload`
   - Open the wizard.
   - Reload.
   - Assert the public view for the current hash appears.
5. `product card starts with the selected bottle`
   - Open bottles.
   - Click `order black`.
   - Assert `#qty-black` is `1`, `#qty-latte` is `0`, and step 1 is visible.
   - Return, click `order latte`, and assert preserved black plus one latte when the draft persists.
6. `sold-out bottle stays visible and cannot start an order`
   - Use the demo control or a mocked catalog with black at zero.
   - Assert the black card is visible, its stock says sold out, and its button is disabled.
   - Assert the latte action remains enabled.
7. `live catalog loading disables purchase actions`
   - Delay the catalog response.
   - Assert the primary and both product buttons are disabled.
   - Resolve the response and assert they enable.
8. `live catalog failure keeps the store readable and closed`
   - Reject the catalog request.
   - Assert the failure stock message, visible cards, disabled actions, and one error toast.
9. `group calls to action follow configuration`
   - Run once with an empty group URL and assert zero visible group blocks.
   - Run once with a URL and assert both links share the URL and open a new tab safely.
10. `about route respects reduced motion`
    - Assert `.route-fill` has no running animation under the default reduced-motion setting.
11. `about route replays its fill animation`
    - Override reduced motion to `no-preference`.
    - Visit about, order, then about.
    - Assert `is-entering` is reapplied.
12. `order fold keeps the primary content visible at 320 by 568`
    - Set 320 by 568.
    - Assert `#batch-status`, `#order-home-h`, `.order-stock`, `#order-prices`, and `#cta-preorder` have `bottom <= innerHeight`.
13. `order fold keeps both actions visible at 375 by 650`
    - Assert both action rectangles have `bottom <= innerHeight`.
14. `order view fits 375 by 800 without page scroll`
    - Assert `scrollHeight <= clientHeight` after the loader closes.
15. `public views reflow without horizontal overflow`
    - Test routes `order`, `bottles`, and `about`.
    - Test widths `320`, `360`, `375`, `768`, and `1280`.
    - Use heights `720`, `800`, `800`, `900`, and `900`.
16. `bottle cards stack when text size removes two-column space`
    - Set 375px width.
    - Apply `font-size: 200%` to the document root.
    - Assert each card width is greater than half the grid width.
    - Assert no horizontal overflow.
17. `customer touch targets meet 44 pixels`
    - Check navigation anchors, both order actions, product order actions, quantity controls, and the confirmation copy button.
18. Keep `the hidden demo admin opens from its documented shortcut`.
19. Keep `the live admin can sign in and update both prices`.
20. Keep `live mode uses the Supabase order service`.

Raise `#copy-ref` from `.btn--tiny` to a customer-safe class with a 44px minimum. Do not change all admin tiny buttons.

The smoke test needs no new case because this redesign does not change exported business logic. Run it unchanged.

#### Commands and pass conditions

Run these commands in order:

```bash
node --check app.js
node smoke-test.js
npm run test:browser
npm run build
cmp index.html dist/index.html
cmp styles.css dist/styles.css
cmp app.js dist/app.js
cmp config.js dist/config.js
```

Pass conditions:

- `node --check` exits zero.
- Every smoke test reports `ok` and the process exits zero.
- Every Playwright test passes with no retry-only success.
- The build exits zero.
- Every `cmp` exits zero.
- `rg -n 'view-home|data-nav="home"|data-nav="lookup"|#facebook-group-link|\.bigstat|id="how"|id="story"|id="follow"' index.html app.js styles.css browser-test.spec.js` returns no obsolete source reference.
- `rg -n '[—–]' index.html app.js README.md qa-notes.md` returns no user-facing prohibited dash.
- Do not run the deploy command.

#### Documentation contract

Update `README.md`:

- Replace the one-page funnel description with the three public views.
- State that mobile is the primary interface.
- State that the order and bottles views ship without waiting for a group URL.
- Keep all production, admin, payment, and deployment instructions unchanged.

Append to `qa-notes.md`:

- The public destinations are `order`, `bottles`, and `about`.
- The order view is the default.
- Mobile widths 320 and 375 are blocking release checks.
- The bottles view uses two columns when readable and stacks for reflow.
- Private wizard and confirmation state never become reloadable routes.
- Missing group and social URLs hide their actions.

#### Rollback points

An implementation agent must verify each point before the next group of edits:

1. After HTML and route renames, run `node --check app.js` and load every public hash.
2. After order-view rendering changes, test demo and delayed live stock before editing bottles.
3. After bottles changes, test both product actions and sold-out behavior before editing about.
4. After about changes, test reduced motion and missing group URLs before changing tests.
5. Before `npm run build`, run the complete browser suite.

Do not use Git rollback commands. Use focused patches if a checkpoint fails.

#### Definition of done

The work is done only when all source edits, automated checks, manual mobile checks, documentation changes, and `dist` synchronization are complete. Deployment is not part of this plan.

---

## Step-by-step tasks

Complete these tasks in order during implementation.

### Step 1: Lock the mobile content and route names

Finalize the smallest customer-facing copy before layout work.

**Actions:**

- Keep `order`, `bottles`, and `about` as the navigation labels.
- Use the shortened support line from this plan.
- Define the live price and stock line formats.
- Define the preview and live trust lines.
- Record the view ID rename map.
- Preserve every required render node or define its guard.

**Affected files:**

- `index.html`
- `app.js`
- `config.js`

---

### Step 2: Build the public navigation and routing

Add stable public destinations without exposing private order state.

**Actions:**

- Add the three topbar anchors.
- Hide the brand name below 375 pixels.
- Keep all navigation labels visible at 320 pixels.
- Add `aria-current="page"` and the underline state.
- Rename the landing and wizard view IDs.
- Update all `data-nav` values and selectors.
- Add one `hashchange` handler.
- Push one same-URL wizard entry and replace that entry after confirmation.
- Restore focus to each public view heading.

**Affected files:**

- `index.html`
- `styles.css`
- `app.js`
- `browser-test.spec.js`

---

### Step 3: Build the compact order view

Make the phone offer clear before the customer scrolls.

**Actions:**

- Remove the large stock card and three-row fact list.
- Add one compact stock line and one compact price line.
- Keep both order actions.
- Add the operational trust line.
- Add the inline bottles invitation.
- Preserve the required stock and environment hooks.
- Add phone safe-area padding.
- Use no fixed-height container.
- Meet the three mobile fold criteria.
- Test open, sold-out, and closed batch states.

**Affected files:**

- `index.html`
- `styles.css`
- `app.js`

---

### Step 4: Build the mobile-first bottles view

Present black and latte together without unsafe compression.

**Actions:**

- Move `#prod-grid` into the bottles view.
- Create the compact card variant.
- Use the intrinsic grid rule from this plan.
- Keep black before latte in source order.
- Use live prices, images, sizes, and stock.
- Add the 44px full-width order button.
- Add the hidden product name to each accessible button label.
- Select one available bottle before the quantity step.
- Reuse the existing live-stock clamp.
- Keep a sold-out product visible and disable its action.

**Affected files:**

- `index.html`
- `styles.css`
- `app.js`
- `browser-test.spec.js`

---

### Step 5: Build the about route in Phase B

Add the requested founder story with the exact fallback copy in the execution contract.

**Actions:**

- Add four semantic timeline list items.
- Use one vertical route at all widths.
- Add one CSS `scaleY()` fill.
- Gate animation with `prefers-reduced-motion`.
- Start the animation after the loader.
- Replay the fill after each return to the view.
- Replace the group-link ID with `[data-group-link]`.
- Hide all group actions when no URL exists.

**Affected files:**

- `index.html`
- `styles.css`
- `app.js`
- `config.js`

---

### Step 6: Update automated checks

Make phone behavior the release gate.

**Actions:**

- Set the default browser-test viewport to 375 by 800.
- Run the full order, lookup, and cancellation flow at that viewport.
- Put 320 and 375 first in the responsive matrix.
- Check horizontal overflow on all three public views.
- Treat the 320 reflow check as the WCAG 1.4.10 check.
- Test the 320 by 568 fold content.
- Test the 375 by 650 fold content.
- Test no order-view page scroll at 375 by 800.
- Test public hashes and browser Back and Forward actions.
- Test the active navigation state and heading focus.
- Test black and latte selection.
- Test sold-out selection prevention.
- Test the hidden Facebook action.
- Keep the existing live mode and admin tests.
- Keep 768 and 1280 checks as desktop regression tests.

**Affected files:**

- `browser-test.spec.js`
- `smoke-test.js`

---

### Step 7: Complete manual QA and prepare the bundle

Verify the real customer flow before publication output changes.

**Actions:**

- Inspect 320 by 568, 375 by 650, and 375 by 800 first.
- Inspect 768 and 1280 after phone checks pass.
- Test a phone safe area in portrait and landscape.
- Test 200 percent text zoom without horizontal page scroll.
- Test open, sold-out, and closed order views.
- Complete one black order and one latte order.
- Find and cancel an order.
- Confirm all touch targets are at least 44px.
- Confirm the route fill waits for the loader.
- Confirm the route fill replays on a second about visit.
- Confirm reduced-motion mode shows the final route immediately.
- Complete a screen reader check as a non-blocking quality review.
- Update the README and QA notes.
- Run `node --check app.js`.
- Run `node smoke-test.js`.
- Run `npm run test:browser`.
- Run `npm run build` after all checks pass.
- Do not deploy without Adam's explicit approval.

**Affected files:**

- `README.md`
- `qa-notes.md`
- `dist/index.html`
- `dist/styles.css`
- `dist/app.js`
- `dist/config.js`

---

## Connections and dependencies

### Files that reference this area

- `index.html` defines all customer and admin views.
- `app.js` targets view IDs, product containers, stock labels, and navigation attributes.
- `styles.css` targets the current hero, product, story, social, view, and footer classes.
- `browser-test.spec.js` locates customer actions by accessible name.
- `README.md` describes the current one-page funnel.
- `qa-notes.md` records the current public and mobile checks.
- `dist/` mirrors reviewed source through the build script.

### Required consistency updates

- Keep the portfolio dark color tokens unchanged.
- Keep all product data in the existing product collection.
- Keep all stock data in the existing catalog response.
- Keep unconfigured social and group actions hidden.
- Keep the admin entry absent from public navigation.
- Keep receipt and product-image privacy rules unchanged.
- Keep the `pre-order` button first in mobile source order.
- Keep black before latte in product source order.

### Effects on existing workflows

- The pre-order wizard keeps its four current steps.
- The lookup flow keeps the reference and phone requirement.
- The confirmation view keeps its immediate result.
- The admin drawer keeps its shortcut and query parameter.
- The Supabase order API needs no change.
- The database schema needs no change.
- The Cloudflare setup needs no change.
- The build and deployment commands stay unchanged.

---

## Validation checklist

- [ ] The topbar shows `order`, `bottles`, and `about` at 320 pixels.
- [ ] The brand name hides below 375 pixels without hiding its accessible name.
- [ ] The order view shows the headline, short subtext, live stock, live prices, and both actions.
- [ ] The 320 by 568 fold includes the primary purchase content.
- [ ] The 375 by 650 fold includes both order actions.
- [ ] The 375 by 800 order view needs no page scroll at default zoom.
- [ ] Text zoom does not clip content or create horizontal page scroll.
- [ ] Phone safe areas do not cover navigation, content, or toasts.
- [ ] The order view links directly to the bottles view.
- [ ] Black stays left and latte stays right when two columns remain readable.
- [ ] The bottle grid stacks when text zoom makes two columns unsafe.
- [ ] Both product cards use live prices, images, sizes, and stock.
- [ ] Each product action opens the quantity step with the correct product.
- [ ] Sold-out products remain visible and cannot start an invalid order.
- [ ] The about view shows four semantic route stops.
- [ ] The route animation uses CSS only.
- [ ] Reduced-motion mode skips the animation.
- [ ] Group actions stay hidden without a configured URL.
- [ ] Public hashes open the correct stable views.
- [ ] Browser Back and Forward actions restore the correct view.
- [ ] A reload never opens an empty wizard or confirmation view.
- [ ] The full order, lookup, and cancellation flow passes at phone width.
- [ ] The admin and live mode tests still pass.
- [ ] No horizontal overflow exists from 320 to 1280 pixels.
- [ ] The publication bundle matches the reviewed source.
- [ ] No deployment occurs without explicit approval.

---

## Success criteria

The implementation is complete when:

1. A 320-pixel phone shows the offer, live stock, prices, and pre-order action before the fold.
2. A 375-pixel phone shows both order actions before the real-phone fold.
3. A visitor can compare black and latte on one bottles view.
4. The public navigation works with touch, keyboard, browser history, and text zoom.
5. The about view presents four compact milestones through one accessible vertical route.
6. The existing order, stock, receipt, lookup, cancellation, and admin behavior passes all tests.
7. The build adds no runtime dependency, database change, or API change.

---

## Notes

- Mobile defines the source layout. Desktop only adds space and larger measures.
- The two-product limit is a brand choice, not a temporary catalog gap.
- Existing order data can later show the actual black and latte demand split.
- Product analytics remain outside this redesign.
- The Facebook group can gain a stronger funnel only after a normal link proves insufficient.
- Later corrections to personal dates or the group URL are content updates, not implementation blockers.
