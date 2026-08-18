const { test, expect } = require('@playwright/test');

const BASE = 'http://127.0.0.1:4173';
const DEMO_CONFIG = "window.AQURYU_BREW_CONFIG={mode:'demo',payments:{},socials:{}};";
const GROUP_URL = 'https://www.facebook.com/groups/aquryu';

// the phone is the primary interface, so it is also the default test device
test.use({ reducedMotion: 'reduce', viewport: { width: 375, height: 800 } });

function configRoute(page, body) {
  return page.route('**/config.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body,
  }));
}

function bootDone(page) {
  return expect(page.locator('#boot')).toBeHidden({ timeout: 5_000 });
}

/** a link by its exact accessible name, so `bottles` never matches `see both bottles` */
function link(page, name) {
  return page.getByRole('link', { name, exact: true });
}

/** a real document load. a hash-only change would keep the current config.js */
async function open(page, hash) {
  await page.goto('about:blank');
  await page.goto(`${BASE}/${hash || ''}`);
  await bootDone(page);
}

function liveSnapshot(stock) {
  return {
    batch: { readyAt: Date.now() + 4 * 86400000, closeAt: Date.now() + 3.5 * 86400000 },
    stock: stock || { black: 12, latte: 12 },
    products: [
      { id: 'black', name: 'black', price: 95, size: '350 ml', blurb: 'straight cold brew.' },
      { id: 'latte', name: 'latte', price: 110, size: '350 ml', blurb: 'cold brew with milk.' },
    ],
  };
}

async function pageWidths(page) {
  return page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
}

async function bottomOf(page, selector) {
  return page.locator(selector).evaluate((el) => el.getBoundingClientRect().bottom);
}

test.beforeEach(async ({ page }) => {
  // playwright 1.62 does not apply the context reducedMotion option here, so set it directly
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await configRoute(page, DEMO_CONFIG);
  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await bootDone(page);
});

test('mobile customer can order, find, and cancel a pickup order', async ({ page }) => {
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));

  await expect(page.locator('[data-action="open-admin"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'pre-order' }).click();
  await page.getByRole('button', { name: 'one more black' }).click();
  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('name or nickname').fill('Adam Test');
  await page.locator('#f-phone').fill('09171234567');
  await page.getByRole('button', { name: 'continue' }).click();
  await page.locator('label.pick:has(input[name="method"][value="pickup"])').click();
  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('payment receipt').setInputFiles('assets/aquryu-dragon.jpg');
  await expect(page.locator('#up-state')).toContainText('receipt ready');
  await page.getByRole('button', { name: 'place pre-order' }).click();
  await expect(page.getByRole('heading', { name: 'your pre-order is in.' })).toBeVisible();

  const reference = await page.locator('#c-ref').textContent();
  expect(reference).toMatch(/^AQ-[2-9A-HJ-NP-Z]{6}$/);

  await link(page, 'back to the store').click();
  await expect(page.locator('#view-order')).toBeVisible();
  await link(page, 'already ordered').click();
  await page.getByLabel('order reference').fill(reference);
  await page.locator('#l-phone').fill('09171234567');
  await page.getByRole('button', { name: 'find my order' }).click();
  await expect(page.locator('#l-status')).toHaveText('reserved');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'cancel this order' }).click();
  await expect(page.locator('#l-status')).toHaveText('cancelled');
  expect(browserErrors).toEqual([]);
});

test('maxim delivery charges nothing and the optional occupation reaches the summary', async ({ page }) => {
  await page.getByRole('button', { name: 'pre-order' }).click();
  await page.getByRole('button', { name: 'one more black' }).click();
  await expect(page.locator('#t1-total')).toHaveText('PHP 95');

  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('name or nickname').fill('Adam Test');
  await page.locator('#f-phone').fill('09171234567');
  await page.locator('#f-occupation').fill('ai engineer');
  await page.getByRole('button', { name: 'continue' }).click();

  // the rider is paid on arrival, so the store total never moves with the delivery choice
  await expect(page.locator('label.pick:has(input[value="maxim"])')).toContainText('you pay the rider');
  await page.locator('#f-address').fill('12 mabini street, poblacion, davao city');
  await page.locator('#f-landmark').fill('beside the blue gate');
  await page.getByRole('button', { name: 'continue' }).click();
  await expect(page.locator('#t4-total')).toHaveText('PHP 95');

  await page.getByLabel('payment receipt').setInputFiles('assets/aquryu-dragon.jpg');
  await expect(page.locator('#up-state')).toContainText('receipt ready');
  await page.getByRole('button', { name: 'place pre-order' }).click();
  await expect(page.getByRole('heading', { name: 'your pre-order is in.' })).toBeVisible();

  const summary = page.locator('#c-summary');
  await expect(summary.locator('.srow', { hasText: 'order total' })).toContainText('PHP 95');
  await expect(summary).not.toContainText('delivery fee');
  await expect(summary.locator('.srow', { hasText: 'industry or occupation' })).toContainText('ai engineer');
  // a maxim customer must know the cost arrives by message
  await expect(page.locator('#c-delivery-note')).toBeVisible();
});

test('a pickup order shows no delivery fee and no empty occupation row', async ({ page }) => {
  await page.getByRole('button', { name: 'pre-order' }).click();
  await page.getByRole('button', { name: 'one more black' }).click();
  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('name or nickname').fill('Adam Test');
  await page.locator('#f-phone').fill('09171234567');
  await page.getByRole('button', { name: 'continue' }).click();
  await page.locator('label.pick:has(input[name="method"][value="pickup"])').click();
  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('payment receipt').setInputFiles('assets/aquryu-dragon.jpg');
  await expect(page.locator('#up-state')).toContainText('receipt ready');
  await page.getByRole('button', { name: 'place pre-order' }).click();

  const summary = page.locator('#c-summary');
  await expect(summary.locator('.srow', { hasText: 'order total' })).toContainText('PHP 95');
  await expect(summary).not.toContainText('delivery fee');
  await expect(summary).not.toContainText('industry or occupation');
  // pickup never needs the delivery cost message
  await expect(page.locator('#c-delivery-note')).toBeHidden();
});

test('public routes support direct load and browser history', async ({ page }) => {
  await open(page, '#bottles');
  await expect(page.locator('#view-bottles')).toBeVisible();
  await expect(link(page, 'bottles')).toHaveAttribute('aria-current', 'page');

  await link(page, 'about').click();
  await expect(page.locator('#view-about')).toBeVisible();
  await expect(link(page, 'about')).toHaveAttribute('aria-current', 'page');
  await expect(link(page, 'bottles')).not.toHaveAttribute('aria-current', 'page');

  await link(page, 'order').click();
  await expect(page.locator('#view-order')).toBeVisible();
  await expect(link(page, 'order')).toHaveAttribute('aria-current', 'page');

  await page.goBack();
  await expect(page.locator('#view-about')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#view-bottles')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#view-about')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#view-order')).toBeVisible();
});

test('unknown hash returns to order', async ({ page }) => {
  await open(page, '#unknown');
  await expect(page.locator('#view-order')).toBeVisible();
  expect(page.url()).toBe(`${BASE}/#order`);
});

test('private order state is not restored by reload', async ({ page }) => {
  await page.getByRole('button', { name: 'pre-order' }).click();
  await expect(page.locator('#view-preorder')).toBeVisible();

  await page.reload();
  await bootDone(page);
  await expect(page.locator('#view-order')).toBeVisible();
  await expect(page.locator('#view-preorder')).toBeHidden();
  await expect(page.locator('#view-confirm')).toBeHidden();
});

test('product card starts with the selected bottle', async ({ page }) => {
  await link(page, 'bottles').click();
  await page.getByRole('button', { name: 'order black', exact: true }).click();
  await expect(page.locator('#view-preorder')).toBeVisible();
  await expect(page.locator('.step[data-step="1"]')).toBeVisible();
  await expect(page.locator('#qty-black')).toHaveValue('1');
  await expect(page.locator('#qty-latte')).toHaveValue('0');

  // the wizard back link carries a css arrow, so its accessible name is not exact
  await page.locator('#view-preorder').getByRole('link', { name: 'back to the store' }).click();
  await expect(page.locator('#view-bottles')).toBeVisible();
  await page.getByRole('button', { name: 'order latte', exact: true }).click();
  await expect(page.locator('#qty-black')).toHaveValue('1');
  await expect(page.locator('#qty-latte')).toHaveValue('1');
});

test('sold-out bottle stays visible and cannot start an order', async ({ page }) => {
  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',apiUrl:'/api/orders',payments:{},socials:{}};");
  await page.route('**/api/orders', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(liveSnapshot({ black: 0, latte: 12 })),
  }));

  await open(page, '#bottles');
  await expect(page.locator('[data-pcard="black"]')).toBeVisible();
  await expect(page.locator('[data-pcard="black"] .stocktag')).toHaveText('0 left');
  await expect(page.getByRole('button', { name: 'sold out black', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'order latte', exact: true })).toBeEnabled();
});

test('the live store never draws a payment code it does not have', async ({ page }) => {
  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',apiUrl:'/api/orders',payments:{},socials:{}};");
  await page.route('**/api/orders', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(liveSnapshot()),
  }));

  await open(page, '');
  for (const id of ['gcash', 'gotyme']) {
    const qr = page.locator(`.qr[data-qr="${id}"]`);
    await expect(qr).toHaveClass(/is-empty/);
    // a drawn code would be an invitation to send money to nobody
    await expect(qr.locator('svg')).toHaveCount(0);
    await expect(qr.locator('img')).toHaveCount(0);
    await expect(qr).toHaveText('no payment code yet');
  }
  await expect(page.locator('#payment-demo-note')).not.toHaveAttribute('hidden', /.*/);
  await expect(page.locator('#order-trust')).toHaveText('choose pickup or maxim. live payments are not open yet.');
  await expect(page.locator('#environment-label')).toHaveText('live pre-orders. the payment codes are not open yet.');
});

test('live catalog loading disables purchase actions', async ({ page }) => {
  let releaseCatalog = () => {};
  const gate = new Promise((resolve) => { releaseCatalog = resolve; });

  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',apiUrl:'/api/orders',payments:{},socials:{}};");
  await page.route('**/api/orders', async (route) => {
    await gate;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(liveSnapshot()),
    });
  });

  await open(page, '#bottles');
  await expect(page.locator('#cta-preorder')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'order black', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'order latte', exact: true })).toBeDisabled();
  await expect(page.locator('.order-stock')).toContainText('checking this batch');
  await expect(page.locator('#cta-preorder')).toHaveText('checking stock');

  releaseCatalog();
  await expect(page.locator('#cta-preorder')).toBeEnabled();
  await expect(page.getByRole('button', { name: 'order black', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'order latte', exact: true })).toBeEnabled();
});

test('live catalog failure keeps the store readable and closed', async ({ page }) => {
  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',apiUrl:'/api/orders',payments:{},socials:{}};");
  await page.route('**/api/orders', (route) => route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'the live stock could not load. try again later.' }),
  }));

  await open(page, '#bottles');
  await expect(page.locator('[data-pcard="black"]')).toBeVisible();
  await expect(page.locator('[data-pcard="latte"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'order black', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'order latte', exact: true })).toBeDisabled();
  await expect(page.locator('.toast.is-bad')).toHaveCount(1);
  await link(page, 'order').click();
  await expect(page.locator('.order-stock')).toContainText('this batch is unavailable right now.');
  await expect(page.locator('#cta-preorder')).toBeDisabled();
});

test('group calls to action follow configuration', async ({ page }) => {
  await link(page, 'about').click();
  await expect(page.locator('[data-group-block]')).toHaveCount(2);
  await expect(page.locator('#view-about [data-group-block]')).toBeHidden();
  await expect(page.locator('[data-group-link]')).toHaveCount(2);

  await configRoute(page, `window.AQURYU_BREW_CONFIG={mode:'demo',payments:{},socials:{facebookGroup:'${GROUP_URL}'}};`);
  await open(page, '#about');
  await expect(page.locator('#view-about [data-group-block]')).toBeVisible();
  const links = page.locator('[data-group-link]');
  await expect(links).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await expect(links.nth(i)).toHaveAttribute('href', GROUP_URL);
    await expect(links.nth(i)).toHaveAttribute('target', '_blank');
    await expect(links.nth(i)).toHaveAttribute('rel', 'noopener');
  }
});

test('the about route draws one plain green line with no animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await link(page, 'about').click();
  await expect(page.locator('#view-about')).toBeVisible();
  // the old animated fill element is gone for good
  await expect(page.locator('.route-fill')).toHaveCount(0);
  await expect(page.locator('.route-track')).toHaveCount(0);

  const line = await page.locator('.route-stop').evaluateAll((stops) => stops.map((stop) => {
    const after = getComputedStyle(stop, '::after');
    return { content: after.content, color: after.backgroundColor, width: after.width, animation: after.animationName };
  }));
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  // every stop except the last carries one segment, so the line ends at the last marker
  expect(line.slice(0, -1).every((s) => s.content !== 'none')).toBe(true);
  expect(line[line.length - 1].content).toBe('none');
  expect(line.slice(0, -1).every((s) => s.width === '2px')).toBe(true);
  expect(line.slice(0, -1).every((s) => s.animation === 'none')).toBe(true);
  expect(accent).toBeTruthy();
});

test('order fold keeps the primary content visible at 320 by 568', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const height = await page.evaluate(() => window.innerHeight);
  for (const selector of ['#batch-status', '#order-home-h', '.order-stock', '#order-prices', '#cta-preorder']) {
    expect(await bottomOf(page, selector), selector).toBeLessThanOrEqual(height);
  }
});

test('order fold keeps both actions visible at 375 by 650', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 650 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const height = await page.evaluate(() => window.innerHeight);
  expect(await bottomOf(page, '#cta-preorder')).toBeLessThanOrEqual(height);
  expect(await bottomOf(page, '[data-public-route="lookup"]')).toBeLessThanOrEqual(height);
});

test('order view fits 375 by 800 without page scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const box = await page.evaluate(() => ({
    scroll: document.documentElement.scrollHeight,
    client: document.documentElement.clientHeight,
  }));
  expect(box.scroll).toBeLessThanOrEqual(box.client);
});

test('public views reflow without horizontal overflow', async ({ page }) => {
  const sizes = [
    { width: 320, height: 720 },
    { width: 360, height: 800 },
    { width: 375, height: 800 },
    { width: 768, height: 900 },
    { width: 1280, height: 900 },
  ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const route of ['order', 'bottles', 'about']) {
      await link(page, route).click();
      await expect(page.locator(`#view-${route}`)).toBeVisible();
      const widths = await pageWidths(page);
      expect(widths.scroll, `${route} at ${size.width}px`).toBeLessThanOrEqual(widths.client);
    }
  }
});

test('bottle cards stack when text size removes two-column space', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await link(page, 'bottles').click();
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });

  const measures = await page.evaluate(() => {
    const grid = document.querySelector('#prod-grid');
    return {
      grid: grid.getBoundingClientRect().width,
      cards: Array.prototype.map.call(grid.children, (card) => card.getBoundingClientRect().width),
    };
  });
  expect(measures.cards).toHaveLength(2);
  for (const width of measures.cards) {
    expect(width).toBeGreaterThan(measures.grid / 2);
  }
  const widths = await pageWidths(page);
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
});

test('customer touch targets meet 44 pixels', async ({ page }) => {
  const selectors = [
    '.store-nav-link',
    '#cta-preorder',
    '[data-public-route="lookup"]',
    '.bottles-invite',
  ];
  for (const selector of selectors) {
    const heights = await page.locator(selector).evaluateAll(
      (nodes) => nodes.map((node) => node.getBoundingClientRect().height),
    );
    expect(heights.length, selector).toBeGreaterThan(0);
    for (const height of heights) expect(height, selector).toBeGreaterThanOrEqual(44);
  }

  await link(page, 'bottles').click();
  const cardButtons = await page.locator('.pcard-order').evaluateAll(
    (nodes) => nodes.map((node) => node.getBoundingClientRect().height),
  );
  expect(cardButtons).toHaveLength(2);
  for (const height of cardButtons) expect(height).toBeGreaterThanOrEqual(44);

  await page.getByRole('button', { name: 'order black', exact: true }).click();
  const stepper = await page.locator('#qty-list .qbtn, #qty-list .qin').evaluateAll(
    (nodes) => nodes.map((node) => node.getBoundingClientRect().height),
  );
  for (const height of stepper) expect(height).toBeGreaterThanOrEqual(44);

  // the copy button is measured in place, because its size is a css rule, not a flow
  const copyHeight = await page.evaluate(() => {
    const view = document.getElementById('view-confirm');
    view.hidden = false;
    const height = document.getElementById('copy-ref').getBoundingClientRect().height;
    view.hidden = true;
    return height;
  });
  expect(copyHeight).toBeGreaterThanOrEqual(44);
});

test('the /admin address opens the admin drawer and closes back to the store', async ({ page }) => {
  // production serves `dist/admin.html` at the clean `/admin` path. the static test
  // server has no such file, so this route makes the same document answer that path.
  const document = require('fs').readFileSync(require('path').join(__dirname, 'index.html'), 'utf8');
  await page.route(`${BASE}/admin`, (route) => route.fulfill({ contentType: 'text/html', body: document }));
  await page.goto('about:blank');
  await page.goto(`${BASE}/admin`);
  await bootDone(page);
  await expect(page.getByRole('dialog', { name: 'admin' })).toBeVisible();

  await page.getByRole('button', { name: 'close admin' }).click();
  await expect(page.getByRole('dialog', { name: 'admin' })).toBeHidden();
  // the admin address never stays in the bar, so a copied link is public
  expect(new URL(page.url()).pathname).toBe('/');
});

test('the hidden demo admin opens from its documented shortcut', async ({ page }) => {
  await page.keyboard.press('Control+Shift+A');
  await expect(page.getByRole('dialog', { name: 'admin' })).toBeVisible();
  await expect(page.getByText('demonstration controls', { exact: true })).toBeVisible();
});

test('the live admin can sign in and update both prices', async ({ page }) => {
  const products = [
    { id: 'black', name: 'black', price: 95, size: '350 ml', blurb: 'straight cold brew.', imageUrl: '/api/orders?asset=product&id=black' },
    { id: 'latte', name: 'latte', price: 110, size: '350 ml', blurb: 'cold brew with milk.', imageUrl: '/api/orders?asset=product&id=latte' },
  ];
  let authenticated = false;
  const actions = [];
  const snapshot = () => ({
    batch: { readyAt: Date.now() + 4 * 86400000, closeAt: Date.now() + 3.5 * 86400000 },
    stock: { black: 12, latte: 12 },
    products,
  });

  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',apiUrl:'/api/orders',payments:{},socials:{}};");
  await page.route('**/api/orders', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 404, body: '' });
    const body = JSON.parse(route.request().postData());
    actions.push(body.action);
    if (body.action === 'catalog') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot()) });
    if (body.action === 'adminLogin') {
      authenticated = body.email === 'adamgemenez@gmail.com' && body.password === 'correct horse';
      return route.fulfill({ status: authenticated ? 200 : 401, contentType: 'application/json', body: JSON.stringify(authenticated ? { authenticated: true } : { error: 'the admin password is incorrect.' }) });
    }
    if (body.action === 'adminSession' && !authenticated) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'sign in to use the admin page.' }) });
    if (body.action === 'adminSession') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true, ...snapshot() }) });
    if (body.action === 'adminOverview') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      batchCode: 'batch-20260817',
      orders: [],
      capacity: { black: { capacity: 12, reserved: 0, left: 12 }, latte: { capacity: 12, reserved: 0, left: 12 } },
      summary: { orders: 0, cancelled: 0, bottles: 0, revenue: 0, maxim: 0, pickup: 0, receiptPending: 0, verified: 0, rejected: 0 },
    }) });
    if (body.action === 'adminUpdatePrices') {
      products[0].price = body.prices.black;
      products[1].price = body.prices.latte;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot()) });
    }
    return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'unexpected action' }) });
  });

  await page.goto(`${BASE}/?admin=1`);
  await expect(page.getByLabel('Supabase email')).toHaveValue('adamgemenez@gmail.com');
  await page.getByLabel('Supabase password').fill('correct horse');
  await page.getByRole('button', { name: 'sign in' }).click();
  await expect(page.getByLabel('black price in PHP')).toHaveValue('95');
  await page.getByLabel('black price in PHP').fill('125');
  await page.getByLabel('latte price in PHP').fill('140');
  await page.getByRole('button', { name: 'save both prices' }).click();
  await expect(page.locator('[data-pcard="black"] .price')).toHaveText('PHP 125');
  expect(actions).toContain('adminLogin');
  expect(actions).toContain('adminSession');
  expect(actions).toContain('adminUpdatePrices');
});

/** the `datetime-local` value in the browser time zone, as the store writes it */
function toInput(ms) {
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** the next friday at 8 am local, at least 20 days out, so the test never sits near now */
function futureFriday() {
  const d = new Date(Date.now() + 20 * 86400000);
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  d.setHours(8, 0, 0, 0);
  return d.getTime();
}

async function adminSchedulePage(page, sink) {
  const products = [
    { id: 'black', name: 'black', price: 95, size: '350 ml', blurb: 'straight cold brew.', imageUrl: '/api/orders?asset=product&id=black' },
    { id: 'latte', name: 'latte', price: 110, size: '350 ml', blurb: 'cold brew with milk.', imageUrl: '/api/orders?asset=product&id=latte' },
  ];
  const batch = { readyAt: Date.now() + 4 * 86400000, closeAt: Date.now() + 3.5 * 86400000 };
  const overview = {
    batchCode: 'batch-20260817',
    orders: [],
    capacity: { black: { capacity: 12, reserved: 0, left: 12 }, latte: { capacity: 12, reserved: 0, left: 12 } },
    summary: { orders: 0, cancelled: 0, bottles: 0, revenue: 0, maxim: 0, pickup: 0, receiptPending: 0, verified: 0, rejected: 0 },
  };
  const snapshot = () => ({ batch, stock: { black: 12, latte: 12 }, products });
  let authenticated = false;

  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',apiUrl:'/api/orders',payments:{},socials:{}};");
  await page.route('**/api/orders', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 404, body: '' });
    const body = JSON.parse(route.request().postData());
    sink.actions.push(body.action);
    const send = (payload, status) => route.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(payload) });
    if (body.action === 'catalog') return send(snapshot());
    if (body.action === 'adminLogin') {
      authenticated = true;
      return send({ authenticated: true });
    }
    if (body.action === 'adminSession' && !authenticated) return send({ error: 'sign in to use the admin page.' }, 401);
    if (body.action === 'adminSession') return send({ authenticated: true, ...snapshot() });
    if (body.action === 'adminOverview') return send(overview);
    if (body.action === 'adminSetBatchDates') {
      sink.sent = body;
      batch.readyAt = body.readyAt;
      batch.closeAt = body.closeAt;
      return send({ ...snapshot(), overview });
    }
    return send({ error: 'unexpected action' }, 400);
  });

  await page.goto(`${BASE}/?admin=1`);
  await page.getByLabel('Supabase password').fill('correct horse');
  await page.getByRole('button', { name: 'sign in' }).click();
  await expect(page.locator('#admin-ready-at')).toHaveValue(toInput(batch.readyAt));
  return batch;
}

test('the live admin can move the release and pre-order close dates', async ({ page }) => {
  const sink = { actions: [], sent: null };
  await adminSchedulePage(page, sink);

  const ready = futureFriday();
  const close = ready - 12 * 3600000;
  await page.locator('#admin-ready-at').fill(toInput(ready));
  await page.locator('#admin-close-at').fill(toInput(close));
  await page.getByRole('button', { name: 'save the batch dates' }).click();

  await expect.poll(() => sink.sent).not.toBeNull();
  expect(sink.sent.readyAt).toBe(ready);
  expect(sink.sent.closeAt).toBe(close);
  // the store copy follows the stored date, so a friday batch never says monday
  await expect(page.locator('#fact-ready')).toHaveText(/^delivery starts friday, /);
  await expect(page.locator('#batch-close-line')).toHaveText(/^closes thursday, /);

  // 320 pixels is a release gate, and the drawer must hold the new fields
  await page.setViewportSize({ width: 320, height: 568 });
  const widths = await pageWidths(page);
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  const panel = await page.locator('#admin').evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }));
  expect(panel.scroll).toBeLessThanOrEqual(panel.client);
});

test('the admin schedule refuses a close time after the release time', async ({ page }) => {
  const sink = { actions: [], sent: null };
  await adminSchedulePage(page, sink);

  const ready = futureFriday();
  await page.locator('#admin-ready-at').fill(toInput(ready));
  await page.locator('#admin-close-at').fill(toInput(ready + 3600000));
  await page.getByRole('button', { name: 'save the batch dates' }).click();

  await expect(page.locator('#admin-schedule-error')).toHaveText('the pre-order close time must come before the release time.');
  expect(sink.actions).not.toContain('adminSetBatchDates');
});

test('the admin schedule refuses a close time in the past', async ({ page }) => {
  const sink = { actions: [], sent: null };
  await adminSchedulePage(page, sink);

  // the inputs use a 15 minute step, so a past time still has to land on the step
  const pastHour = Math.floor((Date.now() - 3600000) / 3600000) * 3600000;
  await page.locator('#admin-ready-at').fill(toInput(pastHour));
  await page.locator('#admin-close-at').fill(toInput(pastHour - 3600000));
  await page.getByRole('button', { name: 'save the batch dates' }).click();

  await expect(page.locator('#admin-schedule-error')).toHaveText('the pre-order close time must be in the future.');
  expect(sink.actions).not.toContain('adminSetBatchDates');
});

test('live mode uses the Supabase order service', async ({ page }) => {
  const batch = { readyAt: Date.now() + 4 * 86400000, closeAt: Date.now() + 3.5 * 86400000 };
  const products = [
    { id: 'black', name: 'black', price: 95, size: '350 ml', blurb: 'straight cold brew.' },
    { id: 'latte', name: 'latte', price: 110, size: '350 ml', blurb: 'cold brew with milk.' },
  ];
  const order = {
    ref: 'AQ-7K4P9M', name: 'Adam Test', phone: '09171234567', items: { black: 1, latte: 0 },
    total: 95, method: 'pickup', address: '', landmark: '', note: '', lat: null, lng: null,
    payment: 'gcash', receipt: { stored: true }, paymentStatus: 'receipt_pending', status: 'reserved',
    createdAt: Date.now(), cancelDeadline: Date.now() + 86400000, canCancel: true,
  };
  const actions = [];

  await configRoute(page, "window.AQURYU_BREW_CONFIG={mode:'supabase',supabaseUrl:'https://test.supabase.co',supabaseAnonKey:'public-test-key',functionName:'brew-orders',payments:{gcashQrUrl:'data:image/png;base64,iVBORw0KGgo=',gotymeQrUrl:'data:image/png;base64,iVBORw0KGgo='},socials:{}};");
  await page.route('https://test.supabase.co/functions/v1/brew-orders', async (route) => {
    const body = JSON.parse(route.request().postData());
    actions.push(body.action);
    const stock = body.action === 'create' ? { black: 11, latte: 12 } : { black: 12, latte: 12 };
    const payload = body.action === 'catalog'
      ? { batch, stock, products }
      : { batch, stock, products, order: body.action === 'cancel' ? { ...order, status: 'cancelled', canCancel: false } : order };
    await route.fulfill({ status: body.action === 'create' ? 201 : 200, contentType: 'application/json', body: JSON.stringify(payload) });
  });

  await open(page, '');
  await expect(page.locator('#order-trust')).toHaveText('choose pickup or maxim. pay by gcash or gotyme.');
  await expect(page.getByRole('button', { name: 'pre-order' })).toBeEnabled();
  await page.getByRole('button', { name: 'pre-order' }).click();
  await page.getByRole('button', { name: 'one more black' }).click();
  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('name or nickname').fill('Adam Test');
  await page.locator('#f-phone').fill('09171234567');
  await page.getByRole('button', { name: 'continue' }).click();
  await page.locator('label.pick:has(input[name="method"][value="pickup"])').click();
  await page.getByRole('button', { name: 'continue' }).click();
  await page.getByLabel('payment receipt').setInputFiles('assets/aquryu-dragon.jpg');
  await expect(page.locator('#up-state')).toContainText('receipt ready');
  await page.getByRole('button', { name: 'place pre-order' }).click();
  await expect(page.locator('#c-ref')).toHaveText('AQ-7K4P9M');
  expect(actions).toContain('catalog');
  expect(actions).toContain('create');
});
