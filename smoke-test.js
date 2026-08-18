/* ============================================================
   aquryu brew / smoke test
   ------------------------------------------------------------
   Covers the two things that must never break in this prototype:
   stock accounting and the cancellation window.

   Run:  node smoke-test.js
   ============================================================ */

const B = require('./app.js');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok    ' + name);
  } catch (err) {
    failed++;
    failures.push({ name, message: err.message });
    console.log('  FAIL  ' + name + '\n          ' + err.message);
  }
}

function eq(actual, expected, what) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error((what || 'value') + ': expected ' + b + ', got ' + a);
}

function ok(cond, what) {
  if (!cond) throw new Error(what || 'expected a truthy value');
}

function throws(fn, matcher, what) {
  let threw = null;
  try { fn(); } catch (e) { threw = e; }
  if (!threw) throw new Error((what || 'call') + ' should have thrown but did not');
  if (matcher && !matcher.test(threw.message)) {
    throw new Error((what || 'call') + ' threw the wrong message: ' + threw.message);
  }
}

/* deterministic reference generator, so tests never collide by luck */
function seededRand(seed) {
  let s = seed >>> 0;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* a fixed wednesday noon, so the batch dates are predictable */
const WED = new Date(2026, 7, 12, 12, 0, 0).getTime();
const H = B.HOUR;

function fresh() {
  const s = B.freshState(WED);
  s.__now = WED;
  return s;
}

function baseDraft(extra) {
  const items = {};
  B.PRODUCTS.forEach(p => { items[p.id] = 0; });
  return Object.assign({
    items,
    name: 'juan dela cruz',
    phone: '09171234567',
    method: 'pickup',
    payment: 'gcash'
  }, extra || {});
}

function order(state, items, extra, atMs) {
  const d = baseDraft(extra);
  Object.keys(items).forEach(k => { d.items[k] = items[k]; });
  return B.placeOrder(state, d, { now: typeof atMs === 'number' ? atMs : WED, rand: seededRand(Date.now() % 100000 + Math.floor(Math.random() * 1e6)) });
}

console.log('\naquryu brew / smoke test\n');

/* ------------------------------------------------------------
   batch dates
   ------------------------------------------------------------ */
console.log('batch');

check('the batch is ready on the coming monday at 8 am', () => {
  const b = B.computeBatch(WED);
  const d = new Date(b.readyAt);
  eq(d.getDay(), 1, 'weekday');
  eq(d.getHours(), 8, 'hour');
  ok(b.readyAt > WED, 'ready date is in the future');
});

check('the batch closes the sunday before, at 8 pm', () => {
  const b = B.computeBatch(WED);
  const d = new Date(b.closeAt);
  eq(d.getDay(), 0, 'weekday');
  eq(d.getHours(), 20, 'hour');
  ok(b.closeAt < b.readyAt, 'close is before ready');
});

/* ------------------------------------------------------------
   stock
   ------------------------------------------------------------ */
console.log('\nstock');

check('a fresh batch has 12 of each flavor', () => {
  eq(B.stockMap(fresh()), { black: 12, latte: 12 });
  eq(B.totalLeft(fresh()), 24);
  eq(B.isSoldOut(fresh()), false);
});

check('an order subtracts stock immediately', () => {
  const s = fresh();
  order(s, { black: 2, latte: 1 });
  eq(B.stockMap(s), { black: 10, latte: 11 });
  eq(B.totalLeft(s), 21);
});

check('the order total uses the current prices', () => {
  const s = fresh();
  const o = order(s, { black: 2, latte: 1 });
  eq(o.total, 2 * 95 + 1 * 110, 'total');
  eq(o.deliveryFee, 0, 'pickup has no delivery fee');
});

check('maxim delivery adds nothing to the order total', () => {
  const s = fresh();
  const o = order(s, { black: 2, latte: 1 }, {
    method: 'maxim',
    address: '12 mabini street, poblacion, davao city',
    landmark: 'beside the blue gate'
  });
  // the customer pays the rider on arrival, so the store never charges delivery
  eq(o.deliveryFee, 0, 'fee');
  eq(o.total, 2 * 95 + 1 * 110, 'total without a fee');
});

check('the optional occupation is kept with the order', () => {
  const s = fresh();
  const o = order(s, { black: 1 }, { occupation: 'software engineer' });
  eq(o.occupation, 'software engineer', 'occupation');
  eq(order(fresh(), { black: 1 }).occupation, '', 'an empty occupation stays empty');
});

check('ordering more than the stock is refused', () => {
  const s = fresh();
  throws(() => order(s, { black: 13 }), /only 12 black left/, 'oversell by one');
  eq(B.stockMap(s).black, 12, 'stock untouched after a refused order');
});

check('overselling is refused across separate orders', () => {
  const s = fresh();
  order(s, { black: 10 });
  throws(() => order(s, { black: 3 }), /only 2 black left/, 'second oversell');
  eq(B.stockMap(s).black, 2);
});

check('an empty order is refused', () => {
  throws(() => order(fresh(), {}), /at least one bottle/, 'empty order');
});

check('taking the exact remaining stock is allowed and sells the batch out', () => {
  const s = fresh();
  order(s, { black: 12, latte: 12 });
  eq(B.stockMap(s), { black: 0, latte: 0 });
  eq(B.isSoldOut(s), true);
  eq(B.totalLeft(s), 0);
});

check('a sold out flavor refuses any further order', () => {
  const s = fresh();
  order(s, { black: 12 });
  throws(() => order(s, { black: 1 }), /black is sold out/, 'sold out flavor');
  // the other flavor still works, so the store stays usable
  const o = order(s, { latte: 1 });
  eq(o.items.latte, 1);
});

check('a cancelled order does not hold stock', () => {
  const s = fresh();
  const o = order(s, { black: 4 });
  B.cancelOrder(s, o.ref, { by: 'customer', now: WED + H });
  eq(B.stockMap(s).black, 12, 'stock after cancel');
  eq(B.totals(s).reserved.black, 0, 'reserved total after cancel');
});

/* ------------------------------------------------------------
   references, phone, lookup
   ------------------------------------------------------------ */
console.log('\nreference and lookup');

check('a reference looks like AQ-7K4P9M', () => {
  for (let i = 0; i < 200; i++) {
    const ref = B.makeRef();
    ok(/^AQ-[2-9A-HJ-NP-Z]{6}$/.test(ref), 'bad reference shape: ' + ref);
  }
});

check('references avoid the characters people misread', () => {
  for (let i = 0; i < 300; i++) {
    ok(!/[O0I1]/.test(B.makeRef().slice(3)), 'reference contained an ambiguous character');
  }
});

check('phone numbers normalize to the 09 form', () => {
  eq(B.normalizePhone('0917 123 4567'), '09171234567');
  eq(B.normalizePhone('+63 917 123 4567'), '09171234567');
  eq(B.normalizePhone('639171234567'), '09171234567');
  eq(B.normalizePhone('9171234567'), '09171234567');
  eq(B.isValidPhone('0917-123-4567'), true);
  eq(B.isValidPhone('12345'), false);
  eq(B.isValidPhone(''), false);
});

check('a bad phone number is refused at order time', () => {
  throws(() => order(fresh(), { black: 1 }, { phone: '12345' }), /philippine mobile number/, 'bad phone');
});

check('a missing name is refused at order time', () => {
  throws(() => order(fresh(), { black: 1 }, { name: ' ' }), /name or nickname/, 'empty name');
});

check('lookup needs the reference and the matching phone', () => {
  const s = fresh();
  const o = order(s, { black: 1 }, { phone: '09171234567' });
  ok(B.findOrder(s, o.ref, '09171234567'), 'exact match should be found');
  ok(B.findOrder(s, o.ref.toLowerCase(), '0917 123 4567'), 'casing and spacing should not matter');
  eq(B.findOrder(s, o.ref, '09999999999'), null, 'wrong phone must not match');
  eq(B.findOrder(s, 'AQ-XXXXXX', '09171234567'), null, 'wrong reference must not match');
});

check('the name is never a lookup key', () => {
  const s = fresh();
  const o = order(s, { black: 1 }, { name: 'juan dela cruz', phone: '09171234567' });
  eq(B.findOrder(s, 'juan dela cruz', '09171234567'), null, 'name must not resolve an order');
  ok(B.findOrder(s, o.ref, '09171234567'), 'the reference still works');
});

/* ------------------------------------------------------------
   cancellation window
   ------------------------------------------------------------ */
console.log('\ncancellation');

check('the deadline is 72 hours when the batch closes later', () => {
  const s = fresh();
  s.batch.closeAt = WED + 200 * H; // push the batch close far out
  const o = order(s, { black: 1 });
  eq(B.cancelDeadline(o, s), WED + 72 * H, 'deadline');
});

check('the batch close wins when it is earlier than 72 hours', () => {
  const s = fresh();
  s.batch.closeAt = WED + 10 * H;
  const o = order(s, { black: 1 });
  eq(B.cancelDeadline(o, s), WED + 10 * H, 'deadline');
  eq(B.canCancel(o, s, WED + 9 * H), true, 'just before the close');
  eq(B.canCancel(o, s, WED + 11 * H), false, 'just after the close, still inside 72 hours');
});

check('a customer can cancel inside the window and stock comes back', () => {
  const s = fresh();
  s.batch.closeAt = WED + 200 * H;
  const o = order(s, { black: 3, latte: 2 });
  eq(B.stockMap(s), { black: 9, latte: 10 });
  B.cancelOrder(s, o.ref, { by: 'customer', now: WED + 71 * H });
  eq(o.status, 'cancelled');
  eq(o.cancelledBy, 'customer');
  eq(B.stockMap(s), { black: 12, latte: 12 }, 'stock restored');
});

check('a customer cannot cancel after 72 hours', () => {
  const s = fresh();
  s.batch.closeAt = WED + 200 * H;
  const o = order(s, { black: 3 });
  eq(B.canCancel(o, s, WED + 73 * H), false, 'canCancel after the window');
  throws(
    () => B.cancelOrder(s, o.ref, { by: 'customer', now: WED + 73 * H }),
    /cancellation has closed/,
    'late customer cancel'
  );
  eq(B.stockMap(s).black, 9, 'stock stays reserved after a refused cancel');
});

check('a customer cannot cancel after the batch closes, even inside 72 hours', () => {
  const s = fresh();
  s.batch.closeAt = WED + 5 * H;
  const o = order(s, { latte: 2 });
  throws(
    () => B.cancelOrder(s, o.ref, { by: 'customer', now: WED + 6 * H }),
    /cancellation has closed/,
    'cancel after the batch closed'
  );
  eq(B.stockMap(s).latte, 10, 'stock stays reserved');
});

check('an admin can cancel after the deadline and stock comes back', () => {
  const s = fresh();
  s.batch.closeAt = WED + 200 * H;
  const o = order(s, { black: 5 });
  eq(B.stockMap(s).black, 7);
  B.cancelOrder(s, o.ref, { by: 'admin', now: WED + 500 * H });
  eq(o.status, 'cancelled');
  eq(o.cancelledBy, 'admin');
  eq(B.stockMap(s).black, 12, 'admin cancel restores stock');
});

check('an order cannot be cancelled twice', () => {
  const s = fresh();
  const o = order(s, { black: 1 });
  B.cancelOrder(s, o.ref, { by: 'customer', now: WED + H });
  throws(() => B.cancelOrder(s, o.ref, { by: 'customer', now: WED + 2 * H }), /already cancelled/, 'double cancel');
  throws(() => B.cancelOrder(s, o.ref, { by: 'admin', now: WED + 2 * H }), /already cancelled/, 'double admin cancel');
  eq(B.stockMap(s).black, 12, 'stock restored exactly once');
});

check('cancelling an unknown reference is refused', () => {
  throws(() => B.cancelOrder(fresh(), 'AQ-ZZZZZZ', { by: 'admin' }), /could not find/, 'unknown reference');
});

check('freed stock can be ordered again', () => {
  const s = fresh();
  const o = order(s, { black: 12 });
  eq(B.isSoldOut(s), false, 'latte is still available');
  eq(B.stockMap(s).black, 0);
  B.cancelOrder(s, o.ref, { by: 'customer', now: WED + H });
  const again = order(s, { black: 12 });
  eq(B.stockMap(s).black, 0, 'the freed bottles were resold');
  eq(again.items.black, 12);
});

/* ------------------------------------------------------------
   batch close blocks new orders
   ------------------------------------------------------------ */
console.log('\nbatch close');

check('a closed batch refuses new orders', () => {
  const s = fresh();
  eq(B.isBatchClosed(s, WED), false, 'open on wednesday');
  eq(B.canOrder(s, WED), true);
  const after = s.batch.closeAt + H;
  eq(B.isBatchClosed(s, after), true, 'closed after the deadline');
  eq(B.canOrder(s, after), false);
  throws(() => order(s, { black: 1 }, {}, after), /this batch has closed/, 'order after close');
});

/* ------------------------------------------------------------
   delivery details
   ------------------------------------------------------------ */
console.log('\ndelivery details');

check('pickup never asks for an address', () => {
  const s = fresh();
  const o = order(s, { black: 1 }, { method: 'pickup' });
  eq(o.method, 'pickup');
  eq(o.address, '', 'address stays empty');
  eq(o.landmark, '', 'landmark stays empty');
});

check('maxim delivery requires an address and a landmark', () => {
  throws(
    () => order(fresh(), { black: 1 }, { method: 'maxim', address: 'short', landmark: 'gate' }),
    /complete address/,
    'short address'
  );
  throws(
    () => order(fresh(), { black: 1 }, { method: 'maxim', address: '12 mabini street, poblacion, davao city', landmark: '' }),
    /landmark/,
    'missing landmark'
  );
});

check('maxim delivery keeps the map pin when one is given', () => {
  const s = fresh();
  const o = order(s, { black: 1 }, {
    method: 'maxim',
    address: '12 mabini street, poblacion, davao city',
    landmark: 'beside the blue gate',
    note: 'call on arrival',
    lat: 7.0731,
    lng: 125.6128
  });
  eq(o.lat, 7.0731);
  eq(o.lng, 125.6128);
  eq(o.note, 'call on arrival');
});

check('maxim delivery works without a pin', () => {
  const s = fresh();
  const o = order(s, { black: 1 }, {
    method: 'maxim',
    address: '12 mabini street, poblacion, davao city',
    landmark: 'beside the blue gate'
  });
  eq(o.lat, null);
  eq(o.lng, null);
});

/* ------------------------------------------------------------
   admin totals
   ------------------------------------------------------------ */
console.log('\nadmin totals');

check('totals group by delivery and pickup and ignore cancelled orders', () => {
  const s = fresh();
  order(s, { black: 2 }, { method: 'pickup' });
  order(s, { latte: 3 }, {
    method: 'maxim',
    address: '12 mabini street, poblacion, davao city',
    landmark: 'beside the blue gate'
  });
  const dead = order(s, { black: 4 }, { method: 'pickup' });

  let t = B.totals(s);
  eq(t.orders, 3, 'reserved orders');
  eq(t.pickup, 2, 'pickup group');
  eq(t.maxim, 1, 'maxim group');
  eq(t.reserved, { black: 6, latte: 3 }, 'reserved bottles');
  eq(t.revenue, 6 * 95 + 3 * 110, 'collected revenue');

  B.cancelOrder(s, dead.ref, { by: 'admin', now: WED + H });
  t = B.totals(s);
  eq(t.orders, 2, 'reserved orders after the admin cancel');
  eq(t.cancelledOrders, 1, 'cancelled orders');
  eq(t.pickup, 1, 'pickup group after the cancel');
  eq(t.reserved, { black: 2, latte: 3 }, 'reserved bottles after the cancel');
  eq(B.stockMap(s), { black: 10, latte: 9 }, 'stock after the cancel');
});

/* ------------------------------------------------------------
   report
   ------------------------------------------------------------ */
console.log('\n' + '-'.repeat(52));
console.log(passed + ' passed, ' + failed + ' failed');
if (failed) {
  console.log('\nfailures:');
  failures.forEach(f => console.log('  - ' + f.name + ': ' + f.message));
}
console.log('');
process.exit(failed ? 1 : 0);
