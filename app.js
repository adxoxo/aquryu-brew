/* ============================================================
   aquryu brew / pre-order funnel
   ------------------------------------------------------------
   One file, two halves.

   1. Pure logic (stock, orders, cancellation windows). No DOM, no
      storage. Exported so `smoke-test.js` can drive it under node.
   2. Browser wiring. Only runs when a `document` exists.

   Stock is never stored. It is derived from the reserved orders, so a
   cancellation restores bottles by construction and the two can never
   drift apart.
   ============================================================ */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AquryuBrew = api;
  if (typeof document !== 'undefined') api.mount();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ============================================================
     1. constants
     ============================================================ */

  var STORE_KEY = 'aquryu.brew.demo.v1';
  var PER_FLAVOR = 12;
  var HOUR = 3600 * 1000;
  var CANCEL_WINDOW_H = 72;
  var MAX_UPLOAD = 50 * 1024 * 1024;   // 50 mb, per the brief
  var TARGET_BYTES = 2 * 1024 * 1024;  // compress toward 2 mb
  var REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O/1/I
  var DAVAO = { lat: 7.0731, lng: 125.6128 };

  var PRODUCTS = [
    {
      id: 'black',
      name: 'black',
      price: 95,
      size: '350 ml',
      imageUrl: '',
      blurb: 'straight cold brew. no sugar, no milk, nothing to soften it. this is the one you drink at 2 am.'
    },
    {
      id: 'latte',
      name: 'latte',
      price: 110,
      size: '350 ml',
      imageUrl: '',
      blurb: 'the same cold brew with milk. smoother going down, still strong enough to matter.'
    }
  ];

  var SOCIALS = [
    { id: 'facebook', label: 'facebook' },
    { id: 'instagram', label: 'instagram' },
    { id: 'tiktok', label: 'tiktok' },
    { id: 'threads', label: 'threads' }
  ];

  /* ============================================================
     2. pure logic
     ============================================================ */

  function productById(id) {
    for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i];
    return null;
  }

  /**
   * Batch dates for the demo. Frozen into state on first run so the
   * demonstration clock controls can actually travel past them.
   * ready  = the coming monday, 8 am
   * closes = the sunday before it, 8 pm
   */
  function computeBatch(baseMs) {
    var d = new Date(baseMs);
    var add = (8 - d.getDay()) % 7;
    if (add === 0) add = 7;
    var ready = new Date(d.getTime());
    ready.setDate(d.getDate() + add);
    ready.setHours(8, 0, 0, 0);
    return { readyAt: ready.getTime(), closeAt: ready.getTime() - 12 * HOUR };
  }

  function freshState(nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    return { version: 1, createdAt: now, clockOffset: 0, batch: computeBatch(now), orders: [] };
  }

  function now(state) {
    return Date.now() + (state && state.clockOffset ? state.clockOffset : 0);
  }

  function isReserved(o) { return o.status === 'reserved'; }

  /** bottles still available, derived from reserved orders only */
  function stockMap(state) {
    var out = {};
    PRODUCTS.forEach(function (p) { out[p.id] = PER_FLAVOR; });
    (state.orders || []).forEach(function (o) {
      if (!isReserved(o)) return;
      Object.keys(o.items || {}).forEach(function (id) {
        if (out[id] === undefined) return;
        out[id] -= o.items[id] || 0;
      });
    });
    Object.keys(out).forEach(function (id) { if (out[id] < 0) out[id] = 0; });
    return out;
  }

  function totalLeft(state) {
    var s = stockMap(state), n = 0;
    Object.keys(s).forEach(function (id) { n += s[id]; });
    return n;
  }

  function isSoldOut(state) { return totalLeft(state) === 0; }
  function isBatchClosed(state, atMs) {
    return (typeof atMs === 'number' ? atMs : now(state)) >= state.batch.closeAt;
  }
  function canOrder(state, atMs) { return !isSoldOut(state) && !isBatchClosed(state, atMs); }

  function orderTotal(items) {
    var t = 0;
    Object.keys(items || {}).forEach(function (id) {
      var p = productById(id);
      if (p) t += p.price * (items[id] || 0);
    });
    return t;
  }

  function itemCount(items) {
    var n = 0;
    Object.keys(items || {}).forEach(function (id) { n += items[id] || 0; });
    return n;
  }

  function makeRef(rand) {
    var r = rand || Math.random, s = '';
    for (var i = 0; i < 6; i++) s += REF_ALPHABET.charAt(Math.floor(r() * REF_ALPHABET.length));
    return 'AQ-' + s;
  }

  function normalizeRef(raw) {
    var s = String(raw == null ? '' : raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.indexOf('AQ') === 0) s = s.slice(2);
    return s ? 'AQ-' + s : '';
  }

  /** philippine mobile numbers, normalized to 09xxxxxxxxx */
  function normalizePhone(raw) {
    var d = String(raw == null ? '' : raw).replace(/[^\d]/g, '');
    if (d.indexOf('63') === 0 && d.length === 12) d = '0' + d.slice(2);
    else if (d.indexOf('9') === 0 && d.length === 10) d = '0' + d;
    return d;
  }

  function isValidPhone(raw) {
    var d = normalizePhone(raw);
    return /^09\d{9}$/.test(d);
  }

  function cancelDeadline(order, state) {
    return Math.min(order.createdAt + CANCEL_WINDOW_H * HOUR, state.batch.closeAt);
  }

  function canCancel(order, state, atMs) {
    if (!order || !isReserved(order)) return false;
    var t = typeof atMs === 'number' ? atMs : now(state);
    return t < cancelDeadline(order, state);
  }

  function fail(msg) { var e = new Error(msg); e.userMessage = msg; throw e; }

  /**
   * Validate and reserve. Throws with a lowercase, customer-ready
   * message on any problem, so callers can show `err.userMessage`.
   */
  function placeOrder(state, draft, opts) {
    opts = opts || {};
    var at = typeof opts.now === 'number' ? opts.now : now(state);
    var rand = opts.rand || Math.random;

    if (isBatchClosed(state, at)) fail('this batch has closed. the next batch opens soon.');

    var items = {}, stock = stockMap(state);
    PRODUCTS.forEach(function (p) {
      var n = Math.floor(Number((draft.items || {})[p.id]) || 0);
      if (n < 0 || !isFinite(n)) fail('choose a real number of bottles.');
      items[p.id] = n;
    });

    var count = itemCount(items);
    if (count === 0) fail('add at least one bottle.');

    for (var i = 0; i < PRODUCTS.length; i++) {
      var p = PRODUCTS[i];
      if (items[p.id] > stock[p.id]) {
        fail(stock[p.id] === 0
          ? p.name + ' is sold out for this batch.'
          : 'only ' + stock[p.id] + ' ' + p.name + ' left. lower the amount.');
      }
    }

    var name = String(draft.name || '').trim();
    if (name.length < 2) fail('enter your name or nickname.');
    if (!isValidPhone(draft.phone)) fail('enter a philippine mobile number like 09171234567.');

    var method = draft.method === 'pickup' ? 'pickup' : 'maxim';
    var address = '', landmark = '', note = '', lat = null, lng = null;
    if (method === 'maxim') {
      address = String(draft.address || '').trim();
      landmark = String(draft.landmark || '').trim();
      note = String(draft.note || '').trim();
      if (address.length < 8) fail('enter your complete address.');
      if (landmark.length < 2) fail('enter a landmark a rider can find.');
      if (typeof draft.lat === 'number' && typeof draft.lng === 'number') {
        lat = draft.lat; lng = draft.lng;
      }
    }

    var payment = draft.payment === 'gotyme' ? 'gotyme' : 'gcash';

    var ref = makeRef(rand), guard = 0;
    while (findByRef(state, ref) && guard++ < 50) ref = makeRef(rand);

    var order = {
      ref: ref,
      name: name,
      occupation: String(draft.occupation || '').trim().slice(0, 80),
      phone: normalizePhone(draft.phone),
      items: items,
      total: orderTotal(items),
      deliveryFee: 0,
      method: method,
      address: address,
      landmark: landmark,
      note: note,
      lat: lat,
      lng: lng,
      payment: payment,
      receipt: draft.receipt || null,
      status: 'reserved',
      createdAt: at,
      cancelledAt: null,
      cancelledBy: null,
      demo: !!draft.demo
    };
    state.orders.push(order);
    return order;
  }

  function findByRef(state, ref) {
    var want = normalizeRef(ref);
    if (!want) return null;
    var list = state.orders || [];
    for (var i = 0; i < list.length; i++) if (list[i].ref === want) return list[i];
    return null;
  }

  /** lookup needs the reference and the phone. the name is never a key. */
  function findOrder(state, ref, phone) {
    var o = findByRef(state, ref);
    if (!o) return null;
    if (o.phone !== normalizePhone(phone)) return null;
    return o;
  }

  function cancelOrder(state, ref, opts) {
    opts = opts || {};
    var by = opts.by === 'admin' ? 'admin' : 'customer';
    var at = typeof opts.now === 'number' ? opts.now : now(state);
    var o = findByRef(state, ref);
    if (!o) fail('we could not find that order.');
    if (!isReserved(o)) fail('this order is already cancelled.');
    if (by === 'customer' && !canCancel(o, state, at)) {
      fail('cancellation has closed for this order. message us if you need help.');
    }
    o.status = 'cancelled';
    o.cancelledAt = at;
    o.cancelledBy = by;
    return o;
  }

  function totals(state) {
    var out = { reserved: {}, cancelled: {}, orders: 0, cancelledOrders: 0, bottles: 0, revenue: 0, maxim: 0, pickup: 0 };
    PRODUCTS.forEach(function (p) { out.reserved[p.id] = 0; out.cancelled[p.id] = 0; });
    (state.orders || []).forEach(function (o) {
      var bucket = isReserved(o) ? out.reserved : out.cancelled;
      Object.keys(o.items || {}).forEach(function (id) {
        if (bucket[id] === undefined) return;
        bucket[id] += o.items[id] || 0;
      });
      if (isReserved(o)) {
        out.orders++;
        out.bottles += itemCount(o.items);
        out.revenue += o.total;
        if (o.method === 'maxim') out.maxim++; else out.pickup++;
      } else {
        out.cancelledOrders++;
      }
    });
    return out;
  }

  var logic = {
    STORE_KEY: STORE_KEY,
    PRODUCTS: PRODUCTS,
    PER_FLAVOR: PER_FLAVOR,
    CANCEL_WINDOW_H: CANCEL_WINDOW_H,
    HOUR: HOUR,
    computeBatch: computeBatch,
    freshState: freshState,
    now: now,
    stockMap: stockMap,
    totalLeft: totalLeft,
    isSoldOut: isSoldOut,
    isBatchClosed: isBatchClosed,
    canOrder: canOrder,
    orderTotal: orderTotal,
    itemCount: itemCount,
    makeRef: makeRef,
    normalizeRef: normalizeRef,
    normalizePhone: normalizePhone,
    isValidPhone: isValidPhone,
    cancelDeadline: cancelDeadline,
    canCancel: canCancel,
    placeOrder: placeOrder,
    findByRef: findByRef,
    findOrder: findOrder,
    cancelOrder: cancelOrder,
    totals: totals,
    productById: productById
  };

  /* ============================================================
     3. browser wiring
     ============================================================ */

  function mount() {
    var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
    var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
    var reduceMotion = function () {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    };

    var config = window.AQURYU_BREW_CONFIG || {};
    var liveMode = config.mode === 'supabase';
    var directApiUrl = String(config.apiUrl || '');
    var remoteStock = null;
    var remoteReady = !liveMode;
    var remoteFailed = false;
    var apiBase = String(config.supabaseUrl || '').replace(/\/$/, '');
    var functionName = config.functionName || 'brew-orders';

    var FALLBACK_IMAGE = '/assets/aquryu-dragon.jpg';
    var FALLBACK_ALT = 'aquryu brew dragon mark';
    var PUBLIC_ROUTES = ['order', 'bottles', 'about', 'lookup'];
    var PUBLIC_HEADINGS = {
      order: '#order-home-h',
      bottles: '#bottles-h',
      about: '#about-h',
      lookup: '#lookup-h'
    };

    /* One page session. History entries from an older session, which a reload
       hands back through `history.state`, must never reopen a private view. */
    var SESSION = String(Date.now()) + '-' + String(Math.random()).slice(2);
    var routeState = { kind: 'public', view: 'order' };
    var privateEntry = false;
    var pendingPrivateRestore = false;

    var state = load();
    var draft = blankDraft();
    var step = 1;
    var submitting = false;
    var lastRef = null;
    var lookupRef = null;
    var map = null, marker = null, mapTried = false;
    var lastFocus = null;
    var adminOverview = null;

    function liveConfigured() {
      return !!directApiUrl || !!(apiBase && config.supabaseAnonKey && functionName);
    }

    function apiRequest(action, payload) {
      if (!liveConfigured()) return Promise.reject(new Error('the live store is not configured yet.'));
      var headers = { 'Content-Type': 'application/json' };
      if (!directApiUrl) {
        headers.apikey = config.supabaseAnonKey;
        headers.Authorization = 'Bearer ' + config.supabaseAnonKey;
      }
      return fetch(directApiUrl || (apiBase + '/functions/v1/' + encodeURIComponent(functionName)), {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(Object.assign({ action: action }, payload || {}))
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.error || 'the store could not complete that request.');
          return data;
        });
      });
    }

    function applyRemoteSnapshot(data) {
      if (data && data.batch) {
        state.batch = {
          readyAt: Number(data.batch.readyAt),
          closeAt: Number(data.batch.closeAt)
        };
      }
      if (data && data.stock) remoteStock = data.stock;
      if (data && Array.isArray(data.products)) {
        data.products.forEach(function (remote) {
          var product = productById(remote.id);
          if (!product) return;
          product.name = remote.name;
          product.price = Number(remote.price);
          product.size = remote.size;
          product.blurb = remote.blurb;
          product.imageUrl = remote.imageUrl || '';
        });
        renderStatic();
      }
      remoteReady = true;
      remoteFailed = false;
      render();
    }

    /** the live catalog is still on the way. never call this state sold out. */
    function catalogLoading() { return liveMode && !remoteReady && !remoteFailed; }
    /** the live catalog request failed. the store stays readable and closed. */
    function catalogUnavailable() { return liveMode && remoteFailed; }

    function currentStock() {
      if (liveMode && !remoteStock) {
        var empty = {};
        PRODUCTS.forEach(function (product) { empty[product.id] = 0; });
        return empty;
      }
      return remoteStock || stockMap(state);
    }
    function currentTotalLeft() {
      var s = currentStock(), n = 0;
      Object.keys(s).forEach(function (id) { n += Number(s[id] || 0); });
      return n;
    }
    function currentSoldOut() { return currentTotalLeft() === 0; }
    function currentClosed() { return liveMode ? Date.now() >= state.batch.closeAt : isBatchClosed(state); }
    function currentCanOrder() {
      if (catalogLoading() || catalogUnavailable()) return false;
      return remoteReady && !currentSoldOut() && !currentClosed();
    }
    function orderCancelDeadline(order) {
      return Number(order.cancelDeadline || cancelDeadline(order, state));
    }
    function orderCanCancel(order) {
      if (typeof order.canCancel === 'boolean') return order.canCancel;
      return canCancel(order, state);
    }

    /* ---------- storage ---------- */

    function load() {
      try {
        var raw = window.localStorage.getItem(STORE_KEY);
        if (raw) {
          var s = JSON.parse(raw);
          if (s && s.version === 1 && s.batch && Array.isArray(s.orders)) return s;
        }
      } catch (e) { /* corrupt or blocked, fall through to a fresh demo */ }
      var fresh = freshState();
      try { window.localStorage.setItem(STORE_KEY, JSON.stringify(fresh)); } catch (e) {}
      return fresh;
    }

    function makeClientToken() {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
      var bytes = new Uint8Array(16);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      var hex = Array.prototype.map.call(bytes, function (value) { return value.toString(16).padStart(2, '0'); }).join('');
      return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
    }

    /**
     * localStorage is a ~5 mb box and a 2 mb receipt is a big tenant.
     * Degrade instead of throwing: drop full receipts oldest first,
     * then thumbnails, and only then give up loudly.
     */
    function persist() {
      var attempts = [
        function () {},
        function () { dropReceiptField('dataUrl'); },
        function () { dropReceiptField('thumbUrl'); }
      ];
      for (var i = 0; i < attempts.length; i++) {
        try {
          attempts[i]();
          window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
          if (i > 0) toast('storage was full. older receipt images were dropped from the demo.', 'bad');
          return true;
        } catch (e) { /* try the next degradation */ }
      }
      toast('this browser could not save the demo state. the page still works until you reload.', 'bad');
      return false;
    }

    function dropReceiptField(field) {
      var list = state.orders.slice().sort(function (a, b) { return a.createdAt - b.createdAt; });
      for (var i = 0; i < list.length; i++) {
        if (list[i].receipt && list[i].receipt[field]) {
          list[i].receipt[field] = null;
          list[i].receipt.dropped = true;
          return;
        }
      }
    }

    function commit() { persist(); render(); }

    function blankDraft() {
      var items = {};
      PRODUCTS.forEach(function (p) { items[p.id] = 0; });
      return {
        clientToken: makeClientToken(),
        items: items, name: '', occupation: '', phone: '', method: 'maxim',
        address: '', landmark: '', note: '', lat: null, lng: null,
        payment: 'gcash', receipt: null
      };
    }

    /* ---------- small helpers ---------- */

    function peso(n) { return 'PHP ' + Number(n || 0).toLocaleString('en-US'); }

    function fmtDate(ms) {
      return new Date(ms).toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
      }).toLowerCase();
    }

    function fmtDateTime(ms) {
      return new Date(ms).toLocaleString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit'
      }).toLowerCase();
    }

    function stockText(left) { return left + ' left'; }

    function itemsText(items) {
      var parts = [];
      PRODUCTS.forEach(function (p) {
        var n = items[p.id] || 0;
        if (n > 0) parts.push(n + ' x ' + p.name);
      });
      return parts.join(', ') || 'nothing';
    }

    function toast(msg, kind) {
      var host = $('#toasts');
      var el = document.createElement('div');
      el.className = 'toast' + (kind ? ' is-' + kind : '');
      el.textContent = msg;
      host.appendChild(el);
      setTimeout(function () {
        el.style.transition = 'opacity .25s';
        el.style.opacity = '0';
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
      }, 4200);
    }

    function setErr(id, msg) {
      var el = document.getElementById(id);
      if (!el) return;
      if (msg) { el.textContent = msg; el.hidden = false; }
      else { el.textContent = ''; el.hidden = true; }
    }

    function clearErrs(root) {
      $$('.err', root || document).forEach(function (e) { e.hidden = true; e.textContent = ''; });
      $$('[aria-invalid]', root || document).forEach(function (e) { e.removeAttribute('aria-invalid'); });
    }

    /* ---------- svg bits ---------- */

    /** a deterministic qr-shaped image for the demonstration. it encodes nothing. */
    function qrSvg(seedStr) {
      var seed = 0;
      for (var i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
      var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      var N = 25, cells = '';
      var finder = function (ox, oy) {
        return '<rect x="' + ox + '" y="' + oy + '" width="7" height="7" fill="#212C21"/>' +
               '<rect x="' + (ox + 1) + '" y="' + (oy + 1) + '" width="5" height="5" fill="#fff"/>' +
               '<rect x="' + (ox + 2) + '" y="' + (oy + 2) + '" width="3" height="3" fill="#212C21"/>';
      };
      var inFinder = function (x, y) {
        return (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
      };
      for (var y = 0; y < N; y++) {
        for (var x = 0; x < N; x++) {
          if (inFinder(x, y)) continue;
          if (rnd() > 0.52) cells += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
        }
      }
      return '<svg viewBox="0 0 ' + N + ' ' + N + '" role="img" aria-label="demonstration qr code">' +
             '<rect width="' + N + '" height="' + N + '" fill="#fff"/>' +
             '<g fill="#212C21">' + cells + '</g>' +
             finder(0, 0) + finder(N - 7, 0) + finder(0, N - 7) +
             '</svg>';
    }

    function socialSvg(id) {
      var open = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
      var paths = {
        facebook: '<path d="M15 3h-2.5A4.5 4.5 0 0 0 8 7.5V11H5.5v4H8v6h4.5v-6H16l.8-4H12.5V7.6c0-.6.4-1 1-1H15z"/>',
        instagram: '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1"/>',
        tiktok: '<path d="M15.5 3.5v9.8a4.3 4.3 0 1 1-3.6-4.24"/><path d="M15.5 3.5c.4 2.6 2 4.2 4.6 4.5"/>',
        threads: '<path d="M12.3 21c-5.2 0-8.3-3.5-8.3-9s3.1-9 8.3-9c3.4 0 5.8 1.5 7 4"/><path d="M8.9 13.7c0 1.6 1.4 2.6 3.1 2.6 2.3 0 3.6-1.4 3.6-4.8 0-2.1-1.6-3.2-3.8-3.2-1.4 0-2.6.4-3.3.9"/><path d="M15.6 11.5c1.5.3 2.5 1.2 2.5 2.6"/>'
      };
      return open + (paths[id] || '') + '</svg>';
    }

    /* ---------- rendering ---------- */

    function renderStatic() {
      // bottle cards. black stays first, latte second, both always rendered.
      $('#prod-grid').innerHTML = PRODUCTS.map(function (p) {
        var hasImage = !!p.imageUrl;
        return '<article class="pcard pcard--store" data-pcard="' + p.id + '">' +
          '<div class="pcard-media">' +
            '<img src="' + escapeHtml(hasImage ? p.imageUrl : FALLBACK_IMAGE) + '" ' +
              'alt="' + (hasImage ? escapeHtml(p.name) + ' bottled cold brew' : FALLBACK_ALT) + '" ' +
              'width="720" height="450" loading="lazy">' +
          '</div>' +
          '<div class="pcard-top"><h3>' + escapeHtml(p.name) + '</h3>' +
            '<span class="price" data-price-text="' + p.id + '">' + peso(p.price) + '</span></div>' +
          '<p class="pcard-blurb">' + escapeHtml(p.blurb) + '</p>' +
          '<div class="pcard-meta">' +
            '<span class="stocktag" data-stock-text="' + p.id + '">' + stockText(PER_FLAVOR) + '</span>' +
            '<span class="sizetag">' + escapeHtml(p.size) + '</span>' +
          '</div>' +
          '<button class="btn pcard-order" type="button" data-action="start-product-order" data-product-id="' + p.id + '">' +
            'order<span class="vh"> ' + escapeHtml(p.name) + '</span>' +
          '</button>' +
          '</article>';
      }).join('');
      // a missing product image swaps to the dragon mark. the media box never collapses.
      $$('#prod-grid .pcard-media img').forEach(function (image) {
        image.addEventListener('error', function () {
          if (image.getAttribute('data-fallback') === 'true') return;
          image.setAttribute('data-fallback', 'true');
          image.alt = FALLBACK_ALT;
          image.src = FALLBACK_IMAGE;
        });
      });

      // quantity rows in step 1
      $('#qty-list').innerHTML = PRODUCTS.map(function (p) {
        return '<div class="qty-row" data-qty-row="' + p.id + '">' +
          '<div class="qty-info">' +
            '<b>' + p.name + '</b>' +
            '<span class="meta">' + peso(p.price) + ' / ' + p.size + '</span>' +
            '<span class="meta stocktag" data-stock-text="' + p.id + '">' + stockText(PER_FLAVOR) + '</span>' +
          '</div>' +
          '<div class="qty">' +
            '<button type="button" class="qbtn" data-delta="-1" data-product="' + p.id + '" aria-label="one less ' + p.name + '">-</button>' +
            '<input class="qin" id="qty-' + p.id + '" type="number" inputmode="numeric" min="0" max="' + PER_FLAVOR + '" step="1" value="0" ' +
              'data-qin="' + p.id + '" aria-label="' + p.name + ' bottles">' +
            '<button type="button" class="qbtn" data-delta="1" data-product="' + p.id + '" aria-label="one more ' + p.name + '">+</button>' +
          '</div></div>';
      }).join('');

      // compact live stock items in the order view
      $('#stat-rows').innerHTML = PRODUCTS.map(function (p) {
        return '<li><b>' + escapeHtml(p.name) + '</b> <span class="n" data-stock-count="' + p.id + '"></span></li>';
      }).join('');

      // the live price line in the order view
      $('#order-prices').textContent = PRODUCTS.map(function (p) {
        return p.name + ' ' + peso(p.price);
      }).join(' / ');

      // payment codes. the live store never draws a code it does not have.
      $$('[data-qr]').forEach(function (el) {
        var id = el.getAttribute('data-qr');
        var url = config.payments && config.payments[id + 'QrUrl'];
        var warning = el.parentNode.querySelector('.qr-warn');
        if (liveMode && url) {
          el.innerHTML = '<img src="' + escapeHtml(url) + '" alt="' + id + ' payment qr code" width="320" height="320">';
          el.classList.add('is-live');
          el.classList.remove('is-empty');
          if (warning) warning.textContent = 'send the exact order total to this account.';
        } else if (liveMode) {
          el.innerHTML = '<span class="qr-empty">no payment code yet</span>';
          el.classList.remove('is-live');
          el.classList.add('is-empty');
          if (warning) warning.textContent = 'this payment code is not open yet.';
        } else {
          el.innerHTML = qrSvg(id);
          el.classList.remove('is-empty');
          if (warning) warning.textContent = 'demonstration code. not a real account.';
        }
      });

      // socials, rendered in every place that asks for them
      $$('[data-socials]').forEach(function (host) {
        host.innerHTML = SOCIALS.map(function (s) {
          var url = config.socials && config.socials[s.id];
          if (!url) return '';
          return '<a class="social" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' +
            socialSvg(s.id) + '<span>' + s.label + '</span></a>';
        }).join('');
        host.hidden = !host.innerHTML;
      });
      // every group call to action follows one configured url, or none of them appear
      var groupUrl = String((config.socials && config.socials.facebookGroup) || '').trim();
      $$('[data-group-link]').forEach(function (link) {
        if (groupUrl) { link.href = groupUrl; link.hidden = false; }
        else { link.removeAttribute('href'); link.hidden = true; }
      });
      $$('[data-group-block]').forEach(function (block) { block.hidden = !groupUrl; });

      var paymentsReady = !!(config.payments && config.payments.gcashQrUrl && config.payments.gotymeQrUrl);
      var trust = $('#order-trust');
      if (trust) {
        if (!liveMode) trust.textContent = 'choose pickup or maxim.';
        else if (paymentsReady) trust.textContent = 'choose pickup or maxim. pay by gcash or gotyme.';
        else trust.textContent = 'choose pickup or maxim. live payments are not open yet.';
      }

      if (liveMode) {
        $('#payment-demo-note').hidden = paymentsReady;
        $('#privacy-note').textContent = 'we store your order details and receipt securely so you can check the order later.';
        var environment = $('#environment-label');
        if (environment) {
          environment.textContent = paymentsReady
            ? 'live pre-orders. receipt review happens in the background.'
            : 'live pre-orders. the payment codes are not open yet.';
        }
        $('#devbar').hidden = true;
        $('#reset-demo').hidden = true;
      } else {
        // the page ships with the live copy, so only the demo replaces it
        $('#privacy-note').textContent = 'demonstration mode keeps your name, number, and receipt in this browser only.';
        var demoEnvironment = $('#environment-label');
        if (demoEnvironment) demoEnvironment.textContent = 'demonstration mode. no live payments.';
      }
    }

    function render() {
      var stock = currentStock();
      var left = currentTotalLeft();
      var loading = catalogLoading();
      var unavailable = catalogUnavailable();
      // only a real catalog snapshot may classify the batch as sold out or closed
      var soldOut = !loading && !unavailable && currentSoldOut();
      var closed = !loading && !unavailable && currentClosed();
      var open = currentCanOrder();

      // every visible stock count, updated in one place
      $$('[data-stock-text]').forEach(function (el) {
        var id = el.getAttribute('data-stock-text');
        var n = stock[id] || 0;
        el.textContent = stockText(n);
        el.classList.toggle('is-out', n === 0);
      });
      $$('[data-stock-count]').forEach(function (el) {
        var id = el.getAttribute('data-stock-count');
        var n = stock[id] || 0;
        el.textContent = String(n);
        el.classList.toggle('is-out', n === 0);
      });
      $$('[data-price-text]').forEach(function (el) {
        var product = productById(el.getAttribute('data-price-text'));
        if (product) el.textContent = peso(product.price);
      });
      $$('[data-pcard]').forEach(function (el) {
        el.classList.toggle('is-out', (stock[el.getAttribute('data-pcard')] || 0) === 0);
      });

      // the compact live stock line
      var statLeft = $('#stat-left');
      var statCapacity = $('#stat-capacity');
      var statRows = $('#stat-rows');
      if (loading || unavailable) {
        statLeft.textContent = '';
        statCapacity.textContent = loading ? 'checking this batch' : 'this batch is unavailable right now.';
        statRows.hidden = true;
      } else {
        statLeft.textContent = String(left);
        statCapacity.textContent = ' left in this batch';
        statRows.hidden = false;
      }

      // batch line
      $('#batch-status').textContent = closed ? 'this batch has closed' : (soldOut ? 'sold out' : 'pre-orders open');
      $('#batch-dot').classList.toggle('is-closed', closed || soldOut);
      $('#batch-close-line').textContent = (closed ? 'closed ' : 'closes ') + fmtDateTime(state.batch.closeAt);
      var factReady = $('#fact-ready');
      if (factReady) {
        // the weekday comes from the batch date, because the admin can move it
        factReady.textContent = 'delivery starts ' + fmtDate(state.batch.readyAt);
      }

      // primary call to action
      var cta = $('#cta-preorder');
      cta.disabled = !open;
      if (loading) cta.textContent = 'checking stock';
      else if (closed) cta.textContent = 'this batch has closed';
      else if (soldOut) cta.textContent = 'sold out';
      else cta.textContent = 'pre-order';
      var note = $('#soldout-note');
      note.hidden = !(soldOut || closed);
      if (soldOut || closed) {
        note.querySelector('strong').textContent = soldOut ? 'this batch is sold out.' : 'this batch has closed.';
        note.querySelector('span').textContent = 'the next batch opens soon.';
      }

      // one order action per bottle card
      $$('[data-action="start-product-order"]').forEach(function (button) {
        var id = button.getAttribute('data-product-id');
        var n = stock[id] || 0;
        var label = 'order';
        if (closed) label = 'batch closed';
        else if (!loading && !unavailable && n === 0) label = 'sold out';
        button.disabled = !open || n === 0;
        if (button.firstChild) button.firstChild.nodeValue = label;
      });

      // step 1 controls clamp to live stock
      PRODUCTS.forEach(function (p) {
        var input = $('[data-qin="' + p.id + '"]');
        var max = stock[p.id] || 0;
        if (!input) return;
        if (draft.items[p.id] > max) draft.items[p.id] = max;
        input.max = String(max);
        input.value = String(draft.items[p.id]);
        input.disabled = max === 0;
        var row = $('[data-qty-row="' + p.id + '"]');
        if (row) row.classList.toggle('is-out', max === 0);
        $$('[data-product="' + p.id + '"]').forEach(function (b) {
          var d = Number(b.getAttribute('data-delta'));
          b.disabled = max === 0 || (d > 0 ? draft.items[p.id] >= max : draft.items[p.id] <= 0);
        });
      });

      var total = orderTotal(draft.items);
      $('#t1-total').textContent = peso(total);
      $('#t4-total').textContent = peso(total);

      renderAdmin();
      $('#dev-clock').textContent = fmtDateTime(now(state)) +
        (state.clockOffset ? ' (+' + Math.round(state.clockOffset / HOUR) + ' h)' : '');
    }

    function renderAdmin() {
      var t = totals(state);
      var stock = currentStock();

      $('#admin-stats').innerHTML =
        '<div class="astat"><span>orders</span><b>' + t.orders + '</b></div>' +
        '<div class="astat"><span>bottles out</span><b>' + t.bottles + '</b></div>' +
        '<div class="astat"><span>demo revenue</span><b>' + peso(t.revenue) + '</b></div>' +
        PRODUCTS.map(function (p) {
          return '<div class="astat"><span>' + p.name + ' left</span><b>' + stock[p.id] + '</b></div>';
        }).join('') +
        '<div class="astat"><span>cancelled</span><b>' + t.cancelledOrders + '</b></div>';

      $('#admin-groups').innerHTML =
        '<div class="agroup"><span>maxim delivery</span><b>' + t.maxim + '</b><small>orders to deliver</small></div>' +
        '<div class="agroup"><span>pickup</span><b>' + t.pickup + '</b><small>orders to hand over</small></div>';

      var list = state.orders.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
      $('#admin-count').textContent = list.length + (list.length === 1 ? ' order' : ' orders');

      if (!list.length) {
        $('#admin-orders').innerHTML = '<p class="empty">no demo orders yet. place one from the store.</p>';
        return;
      }

      $('#admin-orders').innerHTML = list.map(function (o) {
        var thumb = o.receipt && (o.receipt.thumbUrl || o.receipt.dataUrl)
          ? '<img class="aorder-thumb" src="' + (o.receipt.thumbUrl || o.receipt.dataUrl) + '" alt="receipt for ' + o.ref + '">'
          : '<div class="aorder-thumb is-empty">' + (o.receipt ? 'image<br>dropped' : 'no<br>receipt') + '</div>';
        var where = o.method === 'pickup'
          ? 'pickup'
          : 'maxim / ' + (o.address || 'no address') + (o.lat != null ? ' / pin ' + o.lat.toFixed(4) + ', ' + o.lng.toFixed(4) : ' / no pin');
        return '<article class="aorder' + (isReserved(o) ? '' : ' is-cancelled') + '">' + thumb +
          '<div class="aorder-main">' +
            '<div class="aorder-top"><b>' + o.ref + '</b>' +
              '<span class="statustag' + (isReserved(o) ? '' : ' is-cancelled') + '">' + o.status + '</span></div>' +
            '<span class="aorder-line ink">' + itemsText(o.items) + ' / ' + peso(o.total) + '</span>' +
            '<span class="aorder-line">' + o.name + ' / ' + o.phone + '</span>' +
            '<span class="aorder-line">' + where + '</span>' +
            '<span class="aorder-line">' + o.payment + ' / ordered ' + fmtDateTime(o.createdAt) + '</span>' +
            (isReserved(o)
              ? '<div class="aorder-acts"><button type="button" class="btn btn--tiny btn--danger" data-admin-cancel="' + o.ref + '">cancel and restore stock</button></div>'
              : '<span class="aorder-line">cancelled by ' + o.cancelledBy + ' on ' + fmtDateTime(o.cancelledAt) + '</span>') +
          '</div></article>';
      }).join('');
    }

    /* ---------- view routing ----------
       Public views are real destinations: `#order`, `#bottles`, `#about`, and
       `#lookup`. The wizard and the confirmation are private view states with
       no hash of their own, so a reload can never open an empty order form. */

    function routeFromHash() {
      var wanted = String(window.location.hash || '').replace(/^#/, '');
      return PUBLIC_ROUTES.indexOf(wanted) >= 0 ? wanted : null;
    }

    function hideAllViews() {
      $$('.view').forEach(function (v) { v.hidden = true; });
    }

    function scrollToTop() {
      window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }

    function focusHeading(selector) {
      var el = $(selector);
      if (el) setTimeout(function () { el.focus(); }, 60);
    }

    function syncPublicNav(view) {
      $$('[data-public-route]').forEach(function (link) {
        if (link.getAttribute('data-public-route') === view) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }

    function resetLookupView() {
      $('#lookup-result').hidden = true;
      lookupRef = null;
      clearErrs($('#view-lookup'));
    }

    function showPublic(view, options) {
      options = options || {};
      hideAllViews();
      var el = document.getElementById('view-' + view);
      if (el) el.hidden = false;
      routeState = { kind: 'public', view: view };
      syncPublicNav(view);
      if (view === 'lookup') resetLookupView();
      scrollToTop();
      if (options.focus) focusHeading(PUBLIC_HEADINGS[view]);
    }

    function showPrivate(view, options) {
      options = options || {};
      hideAllViews();
      var el = document.getElementById('view-' + view);
      if (el) el.hidden = false;
      routeState = { kind: 'private', view: view };
      syncPublicNav(null);
      scrollToTop();
      if (options.focus) focusHeading(options.focus);
    }

    function enterPublicFromLocation(options) {
      var view = routeFromHash();
      if (!view) {
        view = 'order';
        window.history.replaceState(null, '', '#order');
      }
      showPublic(view, options);
    }

    /** one same-url history entry, so Back leaves the wizard instead of the site */
    function enterWizard() {
      window.history.pushState({ privateView: 'preorder', session: SESSION }, '', window.location.href);
      privateEntry = true;
      showPrivate('preorder');
    }

    function leavePrivateView() {
      if (privateEntry) { window.history.back(); return; }
      window.history.replaceState(null, '', '#order');
      showPublic('order', { focus: true });
    }

    function goStep(n, opts) {
      opts = opts || {};
      if (n > step && !opts.skipValidation && !validateStep(step)) return;
      step = n;
      $$('.step').forEach(function (s) { s.hidden = Number(s.getAttribute('data-step')) !== n; });
      $$('#stepbar li').forEach(function (li) {
        var i = Number(li.getAttribute('data-step'));
        li.classList.toggle('is-now', i === n);
        li.classList.toggle('is-done', i < n);
      });
      var h = $('.step[data-step="' + n + '"] .step-h');
      if (h && opts.focus !== false) {
        h.focus();
        h.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
      }
      if (n === 3 && draft.method === 'maxim') initMap();
      render();
    }

    /* ---------- validation per step ---------- */

    function validateStep(n) {
      clearErrs($('.step[data-step="' + n + '"]'));
      var stock = currentStock();

      if (n === 1) {
        if (itemCount(draft.items) === 0) { setErr('err-qty', 'add at least one bottle.'); return false; }
        for (var i = 0; i < PRODUCTS.length; i++) {
          var p = PRODUCTS[i];
          if (draft.items[p.id] > stock[p.id]) {
            setErr('err-qty', 'only ' + stock[p.id] + ' ' + p.name + ' left. lower the amount.');
            return false;
          }
        }
        return true;
      }

      if (n === 2) {
        var ok = true;
        if (String(draft.name || '').trim().length < 2) {
          setErr('err-name', 'enter your name or nickname.');
          $('#f-name').setAttribute('aria-invalid', 'true');
          ok = false;
        }
        if (!isValidPhone(draft.phone)) {
          setErr('err-phone', 'enter a philippine mobile number like 09171234567.');
          $('#f-phone').setAttribute('aria-invalid', 'true');
          ok = false;
        }
        if (!ok) focusFirstInvalid(2);
        return ok;
      }

      if (n === 3) {
        if (draft.method === 'pickup') return true;
        var good = true;
        if (String(draft.address || '').trim().length < 8) {
          setErr('err-address', 'enter your complete address, including the street and barangay.');
          $('#f-address').setAttribute('aria-invalid', 'true');
          good = false;
        }
        if (String(draft.landmark || '').trim().length < 2) {
          setErr('err-landmark', 'enter a landmark a rider can find from the road.');
          $('#f-landmark').setAttribute('aria-invalid', 'true');
          good = false;
        }
        if (!good) focusFirstInvalid(3);
        return good;
      }

      if (n === 4) {
        if (!draft.receipt) {
          setErr('err-receipt', 'upload your payment receipt.');
          $('#f-receipt').focus();
          return false;
        }
        return true;
      }

      return true;
    }

    function focusFirstInvalid(n) {
      var el = $('.step[data-step="' + n + '"] [aria-invalid="true"]');
      if (el) el.focus();
    }

    /* ---------- receipt handling ---------- */

    function loadBitmap(file) {
      if (window.createImageBitmap) {
        return window.createImageBitmap(file).catch(function () { return viaImg(file); });
      }
      return viaImg(file);
    }

    function viaImg(file) {
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
        img.src = url;
      });
    }

    function readDataUrl(file) {
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.onerror = function () { reject(new Error('read failed')); };
        fr.readAsDataURL(file);
      });
    }

    function dataUrlBytes(s) {
      var i = s.indexOf(',');
      var b64 = i >= 0 ? s.slice(i + 1) : s;
      var pad = b64.charAt(b64.length - 1) === '=' ? (b64.charAt(b64.length - 2) === '=' ? 2 : 1) : 0;
      return Math.floor(b64.length * 3 / 4) - pad;
    }

    function drawScaled(src, maxDim, quality) {
      var w = src.width, h = src.height;
      var scale = Math.min(1, maxDim / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(src, 0, 0, cw, ch);
      return c.toDataURL('image/jpeg', quality);
    }

    /**
     * Accept up to 50 mb, hand back something at or under 2 mb.
     * If the browser cannot decode the format at all, keep the original
     * when it is already small enough, otherwise say so plainly.
     */
    function processReceipt(file) {
      if (!file) return Promise.reject(new Error('no file'));
      if (file.type && file.type.indexOf('image/') !== 0) {
        return Promise.reject(new Error('choose an image file, like a screenshot.'));
      }
      if (file.size > MAX_UPLOAD) {
        return Promise.reject(new Error('that image is over 50 mb. choose a smaller one.'));
      }

      return loadBitmap(file).then(function (bmp) {
        var dims = [1800, 1400, 1100, 850];
        var qualities = [0.84, 0.72, 0.6, 0.46];
        var best = null;
        for (var d = 0; d < dims.length; d++) {
          for (var q = 0; q < qualities.length; q++) {
            var url = drawScaled(bmp, dims[d], qualities[q]);
            best = url;
            if (dataUrlBytes(url) <= TARGET_BYTES) {
              return finish(url, drawScaled(bmp, 200, 0.6), true);
            }
          }
        }
        return finish(best, drawScaled(bmp, 200, 0.6), true);
      }).catch(function (err) {
        if (err && err.message && /over 50 mb|image file/.test(err.message)) throw err;
        // the browser could not decode it (heic and friends). keep it only if it is small.
        if (file.size <= TARGET_BYTES) {
          return readDataUrl(file).then(function (url) { return finish(url, null, false); });
        }
        throw new Error('this browser cannot read that image. save it as a jpg or png and try again.');
      });

      function finish(dataUrl, thumbUrl, compressed) {
        return {
          dataUrl: dataUrl,
          thumbUrl: thumbUrl,
          name: file.name || 'receipt',
          type: compressed ? 'image/jpeg' : (file.type || 'image/*'),
          originalBytes: file.size,
          bytes: dataUrlBytes(dataUrl),
          compressed: compressed
        };
      }
    }

    function kb(bytes) {
      if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' mb';
      return Math.max(1, Math.round(bytes / 1024)) + ' kb';
    }

    function onReceiptPick(file) {
      var stateEl = $('#up-state');
      var prev = $('#receipt-prev');
      setErr('err-receipt', '');
      $('#up-name').textContent = file ? file.name : 'no file chosen';

      if (!file) {
        draft.receipt = null;
        stateEl.hidden = true;
        prev.hidden = true;
        return;
      }

      stateEl.hidden = false;
      stateEl.className = 'up-state is-busy';
      stateEl.textContent = 'reading and compressing your image...';
      prev.hidden = true;

      processReceipt(file).then(function (r) {
        draft.receipt = r;
        $('#receipt-img').src = r.dataUrl;
        $('#receipt-cap').textContent = r.compressed
          ? 'compressed from ' + kb(r.originalBytes) + ' to ' + kb(r.bytes)
          : 'kept as sent, ' + kb(r.bytes);
        prev.hidden = false;
        stateEl.className = 'up-state is-ok';
        stateEl.textContent = 'receipt ready. ' + (r.compressed
          ? 'compressed to ' + kb(r.bytes) + '.'
          : 'stored at ' + kb(r.bytes) + '.');
      }).catch(function (err) {
        draft.receipt = null;
        prev.hidden = true;
        stateEl.className = 'up-state is-bad';
        stateEl.textContent = 'that image did not go through.';
        setErr('err-receipt', err.message || 'that image did not go through.');
      });
    }

    /* ---------- leaflet map ---------- */

    function loadScript(src) {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = resolve;
        s.onerror = function () { reject(new Error('script failed')); };
        document.head.appendChild(s);
      });
    }

    function initMap() {
      if (mapTried) { if (map) setTimeout(function () { map.invalidateSize(); }, 60); return; }
      mapTried = true;

      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);

      var timeout = setTimeout(function () { failMap(); }, 8000);

      loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js').then(function () {
        clearTimeout(timeout);
        if (!window.L) return failMap();
        try { buildMap(); } catch (e) { failMap(); }
      }).catch(function () {
        clearTimeout(timeout);
        failMap();
      });
    }

    function failMap() {
      var fb = $('#map-fallback');
      if (fb) fb.hidden = false;
    }

    function buildMap() {
      var L = window.L;
      map = L.map('map', { scrollWheelZoom: false }).setView([DAVAO.lat, DAVAO.lng], 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(map);

      var icon = L.divIcon({ className: '', html: '<div class="pinmark"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

      function setPin(latlng) {
        draft.lat = Number(latlng.lat.toFixed(6));
        draft.lng = Number(latlng.lng.toFixed(6));
        if (!marker) {
          marker = L.marker(latlng, { icon: icon, draggable: true, keyboard: true, title: 'your delivery pin' }).addTo(map);
          marker.on('dragend', function () { setPin(marker.getLatLng()); });
        } else {
          marker.setLatLng(latlng);
        }
        var line = $('#pin-line');
        line.textContent = 'pin placed at ' + draft.lat.toFixed(5) + ', ' + draft.lng.toFixed(5) + '.';
        line.classList.add('is-set');
        $('#clear-pin').hidden = false;
      }

      map.on('click', function (e) { setPin(e.latlng); });
      if (draft.lat != null && draft.lng != null) setPin({ lat: draft.lat, lng: draft.lng });
      setTimeout(function () { map.invalidateSize(); }, 120);
    }

    /* ---------- summaries ---------- */

    function summaryHtml(order) {
      var fee = Number(order.deliveryFee || 0);
      var rows = [
        ['bottles', itemsText(order.items), true]
      ];
      if (fee > 0) {
        rows.push(['bottles total', peso(order.total - fee), false]);
        rows.push(['delivery fee', peso(fee), false]);
      }
      rows.push(['order total', peso(order.total), true]);
      rows.push(['name', order.name, false]);
      if (order.occupation) rows.push(['industry or occupation', order.occupation, false]);
      rows.push(['phone', order.phone, false]);
      rows.push(['how you get it', order.method === 'pickup' ? 'pickup at the drop point' : 'maxim delivery', false]);
      if (order.method === 'maxim') {
        rows.push(['address', order.address, false]);
        rows.push(['landmark', order.landmark, false]);
        if (order.note) rows.push(['delivery note', order.note, false]);
        rows.push(['map pin', order.lat != null ? order.lat.toFixed(5) + ', ' + order.lng.toFixed(5) : 'no pin placed', false]);
      }
      rows.push(['payment method', order.payment, false]);
      rows.push(['receipt', order.receipt
        ? (order.receipt.dataUrl || order.receipt.thumbUrl ? 'saved with your order' : 'saved, image dropped by demo storage')
        : 'none uploaded', false]);
      rows.push(['ordered on', fmtDateTime(order.createdAt), false]);

      return rows.map(function (r) {
        return '<div class="srow"><dt>' + r[0] + '</dt><dd' + (r[2] ? ' class="strong"' : '') + '>' + escapeHtml(r[1]) + '</dd></div>';
      }).join('');
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function showConfirmation(order) {
      lastRef = order.ref;
      $('#c-ref').textContent = order.ref;
      $('#c-summary').innerHTML = summaryHtml(order);
      $('#c-ready').textContent = fmtDateTime(state.batch.readyAt);
      // the rider is paid on arrival, so the customer must expect the cost by message
      var deliveryNote = $('#c-delivery-note');
      if (deliveryNote) deliveryNote.hidden = order.method !== 'maxim';
      $('#c-deadline').textContent = fmtDateTime(orderCancelDeadline(order)) +
        '. after that the cancel button goes away.';
      // the confirmation replaces the wizard entry, so Back never reopens the form
      window.history.replaceState({ privateView: 'confirm', session: SESSION }, '', window.location.href);
      showPrivate('confirm', { focus: '#confirm-h' });
    }

    /* ---------- lookup ---------- */

    function renderLookup(order) {
      lookupRef = order.ref;
      $('#lookup-result').hidden = false;
      $('#l-out-ref').textContent = order.ref;
      var tag = $('#l-status');
      tag.textContent = order.status;
      tag.classList.toggle('is-cancelled', !isReserved(order));
      $('#l-summary').innerHTML = summaryHtml(order);

      var zone = $('#l-cancel-zone');
      if (!isReserved(order)) {
        zone.innerHTML = '<div class="notice"><b>this order is cancelled.</b>' +
          '<span>we put ' + itemCount(order.items) + ' bottles back into the batch on ' +
          fmtDateTime(order.cancelledAt) + '.</span></div>';
        return;
      }
      if (orderCanCancel(order)) {
        zone.innerHTML = '<div class="notice"><b>you can cancel until</b><span>' +
          fmtDateTime(orderCancelDeadline(order)) + '</span></div>' +
          '<div class="step-actions"><button type="button" class="btn btn--danger" id="do-cancel">cancel this order</button></div>';
      } else {
        zone.innerHTML = '<div class="notice notice--warn"><b>cancellation has closed for this order. message us if you need help.</b>' +
          '<span>the window ended ' + fmtDateTime(orderCancelDeadline(order)) + '.</span></div>';
      }
    }

    function refreshLookup() {
      if (!lookupRef) return;
      var o = findByRef(state, lookupRef);
      if (o) renderLookup(o);
    }

    /* ---------- admin drawer ---------- */

    function setAdminView(authenticated) {
      $('#admin-login').hidden = !liveMode || authenticated;
      $('#admin-live').hidden = !liveMode || !authenticated;
      $('#admin-demo').hidden = liveMode;
      $('#admin-hint').textContent = liveMode
        ? (authenticated ? 'manage prices, images, stock, orders, and payments.' : 'sign in to manage the live store.')
        : 'demonstration controls for local orders.';
      if (authenticated) populateAdminProducts();
      else adminOverview = null;
    }

    /* ---------- live admin: orders, payments, and stock ---------- */

    function paymentLabel(status) {
      if (status === 'verified') return 'payment verified';
      if (status === 'rejected') return 'payment rejected';
      return 'receipt pending';
    }

    function paymentClass(status) {
      if (status === 'verified') return '';
      if (status === 'rejected') return ' is-cancelled';
      return ' is-pending';
    }

    function loadAdminOverview() {
      var refresh = $('#admin-refresh');
      if (refresh) setButtonBusy(refresh, true, 'refresh', 'loading...');
      return apiRequest('adminOverview', { limit: 100 }).then(function (data) {
        applyAdminOverview(data);
      }).catch(function (err) {
        toast(err.message || 'the orders could not load.', 'bad');
      }).finally(function () {
        if (refresh) setButtonBusy(refresh, false, 'refresh', 'loading...');
      });
    }

    function applyAdminOverview(data) {
      if (!data) return;
      adminOverview = data;
      populateAdminStock();
      populateAdminSchedule();
      renderLiveStats();
      renderLiveOrders();
    }

    function populateAdminStock() {
      var capacity = (adminOverview && adminOverview.capacity) || {};
      var label = $('#admin-batch-label');
      if (label) label.textContent = (adminOverview && adminOverview.batchCode) || 'current batch';
      PRODUCTS.forEach(function (product) {
        var row = capacity[product.id] || { capacity: 0, reserved: 0, left: 0 };
        var input = $('#admin-stock-' + product.id);
        if (input && document.activeElement !== input) input.value = String(row.capacity);
        var hint = $('[data-stock-hint="' + product.id + '"]');
        if (hint) hint.textContent = 'reserved ' + row.reserved + '. left ' + row.left + '.';
      });
    }

    /** a `datetime-local` value in the browser time zone, from an absolute time */
    function toDateTimeInput(ms) {
      function pad(n) { return (n < 10 ? '0' : '') + n; }
      var d = new Date(ms);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function populateAdminSchedule() {
      var label = $('#admin-schedule-label');
      if (label) label.textContent = (adminOverview && adminOverview.batchCode) || 'current batch';
      [['#admin-ready-at', state.batch.readyAt], ['#admin-close-at', state.batch.closeAt]].forEach(function (pair) {
        var input = $(pair[0]);
        // a save in progress must not lose what the admin types
        if (input && document.activeElement !== input) input.value = toDateTimeInput(pair[1]);
      });
    }

    function renderLiveStats() {
      var host = $('#admin-live-stats');
      if (!host) return;
      var s = (adminOverview && adminOverview.summary) || {};
      var capacity = (adminOverview && adminOverview.capacity) || {};
      host.innerHTML =
        '<div class="astat"><span>orders</span><b>' + (s.orders || 0) + '</b></div>' +
        '<div class="astat"><span>bottles out</span><b>' + (s.bottles || 0) + '</b></div>' +
        '<div class="astat"><span>revenue</span><b>' + peso(s.revenue || 0) + '</b></div>' +
        PRODUCTS.map(function (p) {
          var row = capacity[p.id] || { left: 0 };
          return '<div class="astat"><span>' + escapeHtml(p.name) + ' left</span><b>' + row.left + '</b></div>';
        }).join('') +
        '<div class="astat"><span>maxim</span><b>' + (s.maxim || 0) + '</b></div>' +
        '<div class="astat"><span>pickup</span><b>' + (s.pickup || 0) + '</b></div>' +
        '<div class="astat"><span>receipts to check</span><b>' + (s.receiptPending || 0) + '</b></div>' +
        '<div class="astat"><span>verified</span><b>' + (s.verified || 0) + '</b></div>' +
        '<div class="astat"><span>rejected</span><b>' + (s.rejected || 0) + '</b></div>' +
        '<div class="astat"><span>cancelled</span><b>' + (s.cancelled || 0) + '</b></div>';
    }

    function renderLiveOrders() {
      var host = $('#admin-live-orders');
      if (!host) return;
      var list = (adminOverview && adminOverview.orders) || [];
      var count = $('#admin-live-count');
      if (count) count.textContent = list.length ? list.length + (list.length === 1 ? ' order' : ' orders') : 'no orders yet';

      if (!list.length) {
        host.innerHTML = '<p class="empty">no live orders yet.</p>';
        return;
      }

      host.innerHTML = list.map(function (o) {
        var reserved = o.status === 'reserved';
        var receiptUrl = '/api/orders?asset=receipt&ref=' + encodeURIComponent(o.ref);
        var thumb = o.hasReceipt
          ? '<a class="aorder-receipt" href="' + receiptUrl + '" target="_blank" rel="noopener" title="open the full receipt">' +
              '<img class="aorder-thumb" src="' + receiptUrl + '" alt="payment receipt for ' + escapeHtml(o.ref) + '" loading="lazy">' +
            '</a>'
          : '<div class="aorder-thumb is-empty">no<br>receipt</div>';
        var where = o.method === 'pickup'
          ? 'pickup'
          : 'maxim / ' + escapeHtml(o.address || 'no address') +
            (o.landmark ? ' / ' + escapeHtml(o.landmark) : '') +
            (o.lat != null && o.lng != null ? ' / pin ' + Number(o.lat).toFixed(4) + ', ' + Number(o.lng).toFixed(4) : ' / no pin');
        var actions = [];
        if (reserved && o.paymentStatus !== 'verified') {
          actions.push('<button type="button" class="btn btn--tiny" data-admin-payment="verified" data-admin-ref="' + escapeHtml(o.ref) + '">mark verified</button>');
        }
        if (reserved && o.paymentStatus !== 'rejected') {
          actions.push('<button type="button" class="btn btn--tiny btn--ghost" data-admin-payment="rejected" data-admin-ref="' + escapeHtml(o.ref) + '">mark rejected</button>');
        }
        if (reserved) {
          actions.push('<button type="button" class="btn btn--tiny btn--danger" data-admin-live-cancel="' + escapeHtml(o.ref) + '">cancel and restore stock</button>');
        }
        return '<article class="aorder' + (reserved ? '' : ' is-cancelled') + '">' + thumb +
          '<div class="aorder-main">' +
            '<div class="aorder-top"><b>' + escapeHtml(o.ref) + '</b>' +
              '<span class="statustag' + (reserved ? '' : ' is-cancelled') + '">' + escapeHtml(o.status) + '</span>' +
              '<span class="statustag' + paymentClass(o.paymentStatus) + '">' + paymentLabel(o.paymentStatus) + '</span></div>' +
            '<span class="aorder-line ink">' + escapeHtml(itemsText(o.items || {})) + ' / ' + peso(o.total) +
              (Number(o.deliveryFee || 0) > 0 ? ' / includes ' + peso(o.deliveryFee) + ' delivery' : '') + '</span>' +
            '<span class="aorder-line">' + escapeHtml(o.name) + ' / ' + escapeHtml(o.phone) +
              (o.occupation ? ' / ' + escapeHtml(o.occupation) : '') + '</span>' +
            '<span class="aorder-line">' + where + '</span>' +
            (o.note ? '<span class="aorder-line">note: ' + escapeHtml(o.note) + '</span>' : '') +
            '<span class="aorder-line">' + escapeHtml(o.payment) + ' / ' + escapeHtml(o.batch || '') + ' / ordered ' + fmtDateTime(o.createdAt) + '</span>' +
            (reserved
              ? '<div class="aorder-acts">' + actions.join('') + '</div>'
              : '<span class="aorder-line">cancelled by ' + escapeHtml(o.cancelledBy || 'customer') + ' on ' + fmtDateTime(o.cancelledAt) + '</span>') +
          '</div></article>';
      }).join('');

      $$('#admin-live-orders .aorder-thumb').forEach(function (image) {
        if (image.tagName !== 'IMG') return;
        image.addEventListener('error', function () {
          var box = document.createElement('div');
          box.className = 'aorder-thumb is-empty';
          box.innerHTML = 'receipt<br>unavailable';
          var target = image.parentNode && image.parentNode.classList.contains('aorder-receipt') ? image.parentNode : image;
          if (target.parentNode) target.parentNode.replaceChild(box, target);
        }, { once: true });
      });
    }

    function populateAdminProducts() {
      PRODUCTS.forEach(function (product) {
        var price = $('#admin-price-' + product.id);
        if (price) price.value = String(product.price);
        var preview = $('[data-admin-preview="' + product.id + '"]');
        if (!preview) return;
        preview.innerHTML = product.imageUrl
          ? '<img src="' + escapeHtml(product.imageUrl + (product.imageUrl.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now()) + '" alt="current ' + escapeHtml(product.name) + ' drink image">'
          : '<span>no image yet</span>';
        var previewImage = preview.querySelector('img');
        if (previewImage) previewImage.addEventListener('error', function () {
          preview.innerHTML = '<span>no image yet</span>';
        }, { once: true });
      });
    }

    function setButtonBusy(button, busy, idleLabel, busyLabel) {
      button.disabled = busy;
      button.classList.toggle('is-busy', busy);
      button.textContent = busy ? busyLabel : idleLabel;
    }

    function checkAdminSession() {
      return apiRequest('adminSession').then(function (data) {
        applyRemoteSnapshot(data);
        setAdminView(true);
        return loadAdminOverview();
      }).catch(function () {
        setAdminView(false);
      });
    }

    /* ---------- the admin entrance ----------
       `/admin` is the one address to remember. The build copies the storefront to
       `dist/admin.html`, and Cloudflare Pages serves that file at the clean `/admin`
       path. `?admin=1` stays as a fallback for a plain local static server. */

    function onAdminPath() {
      return /^\/admin(\.html)?\/?$/.test(window.location.pathname);
    }

    function wantsAdmin() {
      return onAdminPath() || new URLSearchParams(window.location.search).get('admin') === '1';
    }

    function openAdmin() {
      lastFocus = document.activeElement;
      $('#admin').hidden = false;
      $('#admin-backdrop').hidden = false;
      document.body.classList.add('locked');
      if (liveMode) checkAdminSession();
      else { setAdminView(false); renderAdmin(); }
      setTimeout(function () { $('#admin-h').focus(); }, 40);
    }

    function closeAdmin() {
      // the visitor leaves the admin address behind, so a copied link stays public
      if (onAdminPath()) window.history.replaceState(null, '', '/' + (window.location.hash || '#order'));
      $('#admin').hidden = true;
      $('#admin-backdrop').hidden = true;
      document.body.classList.remove('locked');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    /* ---------- the loader ---------- */

    function runBoot() {
      var boot = $('#boot');
      if (!boot) return;
      var reduce = reduceMotion();
      var HOLD = reduce ? 0 : 1700;
      var CAP = reduce ? 200 : 2800;
      var t0 = Date.now();
      var done = false;

      function finish() {
        if (done) return;
        done = true;
        boot.classList.add('done');
        setTimeout(function () {
          if (boot.parentNode) boot.parentNode.removeChild(boot);
        }, reduce ? 220 : 700);
      }
      function settle() {
        setTimeout(finish, Math.max(0, HOLD - (Date.now() - t0)));
      }
      if (document.readyState === 'complete') settle();
      else window.addEventListener('load', settle, { once: true });
      setTimeout(finish, CAP);
    }

    /* ---------- events ---------- */

    function bind() {
      // one hash handler for every public destination
      window.addEventListener('hashchange', function () {
        if (pendingPrivateRestore) { pendingPrivateRestore = false; return; }
        enterPublicFromLocation({ focus: true });
      });

      window.addEventListener('popstate', function (e) {
        var entry = e.state;
        // history state from an older page session never reopens a private view
        if (entry && entry.privateView && entry.session === SESSION) {
          pendingPrivateRestore = true;
          setTimeout(function () { pendingPrivateRestore = false; }, 0);
          showPrivate(entry.privateView);
          return;
        }
        privateEntry = false;
        enterPublicFromLocation({ focus: true });
      });

      // navigation
      document.addEventListener('click', function (e) {
        // the wizard and confirmation leave through history, not through the hash
        var back = e.target.closest('[data-store-back]');
        if (back) {
          e.preventDefault();
          leavePrivateView();
          return;
        }

        var routeLink = e.target.closest('a[href^="#"]');
        if (routeLink) {
          var wanted = routeLink.getAttribute('href').replace(/^#/, '');
          if (PUBLIC_ROUTES.indexOf(wanted) >= 0) {
            // the hash cannot change here, so nothing else would leave the private view
            if (routeState.kind === 'private' && window.location.hash === '#' + wanted) {
              e.preventDefault();
              showPublic(wanted, { focus: true });
            }
            return;
          }
        }

        var act = e.target.closest('[data-action]');
        if (act) {
          var a = act.getAttribute('data-action');
          if (a === 'start-order') startOrder();
          if (a === 'start-product-order') startProductOrder(act.getAttribute('data-product-id'));
          if (a === 'open-admin') openAdmin();
          if (a === 'close-admin') closeAdmin();
          return;
        }

        var goEl = e.target.closest('[data-go]');
        if (goEl) { goStep(Number(goEl.getAttribute('data-go'))); return; }

        var adminCancel = e.target.closest('[data-admin-cancel]');
        if (adminCancel) {
          var ref = adminCancel.getAttribute('data-admin-cancel');
          if (!window.confirm('cancel ' + ref + ' and put the bottles back into the batch?')) return;
          try {
            var o = cancelOrder(state, ref, { by: 'admin' });
            commit();
            refreshLookup();
            toast(o.ref + ' cancelled. ' + itemCount(o.items) + ' bottles are back in stock.', 'good');
          } catch (err) { toast(err.userMessage || 'that did not work.', 'bad'); }
          return;
        }

        if (e.target.id === 'do-cancel') {
          if (!window.confirm('cancel this order? the bottles go back into the batch.')) return;
          if (liveMode) {
            var cancelBtn = e.target;
            cancelBtn.disabled = true;
            cancelBtn.textContent = 'cancelling order...';
            apiRequest('cancel', { ref: lookupRef, phone: $('#l-phone').value.trim() }).then(function (data) {
              applyRemoteSnapshot(data);
              renderLookup(data.order);
              toast('order cancelled. the bottles are back in stock.', 'good');
            }).catch(function (err) {
              toast(err.message || 'that did not work.', 'bad');
              cancelBtn.disabled = false;
              cancelBtn.textContent = 'cancel this order';
            });
            return;
          }
          try {
            var c = cancelOrder(state, lookupRef, { by: 'customer' });
            commit();
            renderLookup(c);
            toast('order cancelled. ' + itemCount(c.items) + ' bottles are back in stock.', 'good');
          } catch (err2) {
            toast(err2.userMessage || 'that did not work.', 'bad');
            refreshLookup();
          }
          return;
        }

        if (e.target.id === 'admin-backdrop') closeAdmin();
      });

      // quantity steppers
      $('#qty-list').addEventListener('click', function (e) {
        var b = e.target.closest('[data-delta]');
        if (!b) return;
        var id = b.getAttribute('data-product');
        var max = currentStock()[id] || 0;
        var next = (draft.items[id] || 0) + Number(b.getAttribute('data-delta'));
        draft.items[id] = Math.max(0, Math.min(max, next));
        setErr('err-qty', '');
        render();
      });

      $('#qty-list').addEventListener('input', function (e) {
        var input = e.target.closest('[data-qin]');
        if (!input) return;
        var id = input.getAttribute('data-qin');
        var max = currentStock()[id] || 0;
        var n = Math.floor(Number(input.value));
        if (!isFinite(n) || n < 0) n = 0;
        if (n > max) { n = max; toast('only ' + max + ' ' + id + ' left in this batch.', 'bad'); }
        draft.items[id] = n;
        setErr('err-qty', '');
        render();
      });

      // step 2 fields, kept in the draft so going back never loses them
      $('#f-name').addEventListener('input', function (e) { draft.name = e.target.value; setErr('err-name', ''); e.target.removeAttribute('aria-invalid'); });
      $('#f-phone').addEventListener('input', function (e) { draft.phone = e.target.value; setErr('err-phone', ''); e.target.removeAttribute('aria-invalid'); });
      $('#f-occupation').addEventListener('input', function (e) { draft.occupation = e.target.value; });

      // step 3
      $$('input[name="method"]').forEach(function (r) {
        r.addEventListener('change', function () {
          draft.method = r.value;
          $('#maxim-block').hidden = r.value !== 'maxim';
          $('#pickup-block').hidden = r.value === 'maxim';
          if (r.value === 'maxim') initMap();
        });
      });
      $('#f-address').addEventListener('input', function (e) { draft.address = e.target.value; setErr('err-address', ''); e.target.removeAttribute('aria-invalid'); });
      $('#f-landmark').addEventListener('input', function (e) { draft.landmark = e.target.value; setErr('err-landmark', ''); e.target.removeAttribute('aria-invalid'); });
      $('#f-note').addEventListener('input', function (e) { draft.note = e.target.value; });
      $('#clear-pin').addEventListener('click', function () {
        draft.lat = null; draft.lng = null;
        if (marker && map) { map.removeLayer(marker); marker = null; }
        $('#pin-line').textContent = 'no pin placed yet.';
        $('#pin-line').classList.remove('is-set');
        $('#clear-pin').hidden = true;
      });

      // step 4
      $$('input[name="payment"]').forEach(function (r) {
        r.addEventListener('change', function () { draft.payment = r.value; });
      });
      $('#f-receipt').addEventListener('change', function (e) {
        onReceiptPick(e.target.files && e.target.files[0]);
      });

      // submit
      $('#order-form').addEventListener('submit', function (e) {
        e.preventDefault();
        submit();
      });

      // confirmation copy button
      $('#copy-ref').addEventListener('click', function () {
        copyText(lastRef || $('#c-ref').textContent);
      });

      // lookup
      $('#lookup-form').addEventListener('submit', function (e) {
        e.preventDefault();
        clearErrs($('#view-lookup'));
        var ref = $('#l-ref').value.trim();
        var phone = $('#l-phone').value.trim();
        if (!ref || !phone) {
          setErr('err-lookup', 'enter both your order reference and your phone number.');
          $('#lookup-result').hidden = true;
          return;
        }
        if (liveMode) {
          var lookupBtn = $('#lookup-form button[type="submit"]');
          lookupBtn.disabled = true;
          lookupBtn.textContent = 'finding your order...';
          apiRequest('lookup', { ref: ref, phone: phone }).then(function (data) {
            applyRemoteSnapshot(data);
            renderLookup(data.order);
          }).catch(function (err) {
            setErr('err-lookup', err.message || 'no order matches that reference and phone number. check both and try again.');
            $('#lookup-result').hidden = true;
            lookupRef = null;
          }).finally(function () {
            lookupBtn.disabled = false;
            lookupBtn.textContent = 'find my order';
          });
          return;
        }
        var o = findOrder(state, ref, phone);
        if (!o) {
          setErr('err-lookup', 'no order matches that reference and phone number. check both and try again.');
          $('#lookup-result').hidden = true;
          lookupRef = null;
          return;
        }
        renderLookup(o);
      });

      // admin
      $('#admin-login').addEventListener('submit', function (e) {
        e.preventDefault();
        setErr('admin-login-error', '');
        var button = $('#admin-login button[type="submit"]');
        setButtonBusy(button, true, 'sign in', 'signing in...');
        apiRequest('adminLogin', {
          email: $('#admin-email').value,
          password: $('#admin-password').value
        }).then(function () {
          $('#admin-password').value = '';
          return checkAdminSession();
        }).catch(function (err) {
          setErr('admin-login-error', err.message || 'the admin sign-in failed.');
        }).finally(function () {
          setButtonBusy(button, false, 'sign in', 'signing in...');
        });
      });

      $('#admin-logout').addEventListener('click', function () {
        apiRequest('adminLogout').finally(function () { setAdminView(false); });
      });

      $('#admin-price-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var button = $('#admin-save-prices');
        setButtonBusy(button, true, 'save both prices', 'saving prices...');
        apiRequest('adminUpdatePrices', {
          prices: {
            black: Number($('#admin-price-black').value),
            latte: Number($('#admin-price-latte').value)
          }
        }).then(function (data) {
          applyRemoteSnapshot(data);
          populateAdminProducts();
          toast('both prices were saved.', 'good');
        }).catch(function (err) {
          toast(err.message || 'the prices could not be saved.', 'bad');
        }).finally(function () {
          setButtonBusy(button, false, 'save both prices', 'saving prices...');
        });
      });

      $('#admin-stock-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var button = $('#admin-save-stock');
        setButtonBusy(button, true, 'save both stock counts', 'saving stock...');
        apiRequest('adminSetCapacity', {
          stock: {
            black: Number($('#admin-stock-black').value),
            latte: Number($('#admin-stock-latte').value)
          }
        }).then(function (data) {
          applyRemoteSnapshot(data);
          applyAdminOverview(data.overview);
          toast('the batch stock was saved.', 'good');
        }).catch(function (err) {
          toast(err.message || 'the stock could not be saved.', 'bad');
        }).finally(function () {
          setButtonBusy(button, false, 'save both stock counts', 'saving stock...');
        });
      });

      $('#admin-schedule-form').addEventListener('submit', function (e) {
        e.preventDefault();
        setErr('admin-schedule-error', '');
        var readyAt = new Date($('#admin-ready-at').value).getTime();
        var closeAt = new Date($('#admin-close-at').value).getTime();
        if (!readyAt || !closeAt) {
          setErr('admin-schedule-error', 'choose both a release time and a pre-order close time.');
          return;
        }
        if (closeAt >= readyAt) {
          setErr('admin-schedule-error', 'the pre-order close time must come before the release time.');
          return;
        }
        if (closeAt <= Date.now()) {
          setErr('admin-schedule-error', 'the pre-order close time must be in the future.');
          return;
        }
        var button = $('#admin-save-schedule');
        setButtonBusy(button, true, 'save the batch dates', 'saving dates...');
        apiRequest('adminSetBatchDates', { readyAt: readyAt, closeAt: closeAt }).then(function (data) {
          applyRemoteSnapshot(data);
          applyAdminOverview(data.overview);
          toast('the batch dates were saved.', 'good');
        }).catch(function (err) {
          setErr('admin-schedule-error', err.message || 'the batch dates could not be saved.');
          toast(err.message || 'the batch dates could not be saved.', 'bad');
        }).finally(function () {
          setButtonBusy(button, false, 'save the batch dates', 'saving dates...');
        });
      });

      $('#admin-refresh').addEventListener('click', function () { loadAdminOverview(); });

      $('#admin-live').addEventListener('click', function (e) {
        var paymentButton = e.target.closest('[data-admin-payment]');
        if (paymentButton) {
          var wanted = paymentButton.getAttribute('data-admin-payment');
          var paymentRef = paymentButton.getAttribute('data-admin-ref');
          if (wanted === 'rejected' && !window.confirm('mark the payment for ' + paymentRef + ' as rejected? this does not cancel the order.')) return;
          paymentButton.disabled = true;
          apiRequest('adminSetPaymentStatus', { ref: paymentRef, paymentStatus: wanted }).then(function (data) {
            applyAdminOverview(data.overview);
            toast(paymentRef + ' is now ' + paymentLabel(wanted) + '.', 'good');
          }).catch(function (err) {
            paymentButton.disabled = false;
            toast(err.message || 'the payment status could not be saved.', 'bad');
          });
          return;
        }

        var cancelButton = e.target.closest('[data-admin-live-cancel]');
        if (cancelButton) {
          var cancelRef = cancelButton.getAttribute('data-admin-live-cancel');
          if (!window.confirm('cancel ' + cancelRef + ' and put the bottles back into the batch?')) return;
          cancelButton.disabled = true;
          apiRequest('adminCancelOrder', { ref: cancelRef }).then(function (data) {
            applyRemoteSnapshot(data);
            applyAdminOverview(data.overview);
            refreshLookup();
            toast(cancelRef + ' was cancelled. the bottles are back in stock.', 'good');
          }).catch(function (err) {
            cancelButton.disabled = false;
            toast(err.message || 'that order could not be cancelled.', 'bad');
          });
          return;
        }

        var button = e.target.closest('[data-upload-product]');
        if (!button) return;
        var productId = button.getAttribute('data-upload-product');
        var input = $('[data-admin-image="' + productId + '"]');
        var file = input.files && input.files[0];
        if (!file) { toast('choose the ' + productId + ' image first.', 'bad'); return; }
        setButtonBusy(button, true, 'upload ' + productId + ' image', 'preparing image...');
        processReceipt(file).then(function (image) {
          setButtonBusy(button, true, 'upload ' + productId + ' image', 'uploading image...');
          return apiRequest('adminUploadImage', { productId: productId, imageDataUrl: image.dataUrl });
        }).then(function (data) {
          var product = productById(productId);
          product.imageUrl = data.imageUrl;
          populateAdminProducts();
          renderStatic();
          render();
          input.value = '';
          toast(productId + ' image was saved.', 'good');
        }).catch(function (err) {
          toast(err.message || 'the product image could not be saved.', 'bad');
        }).finally(function () {
          setButtonBusy(button, false, 'upload ' + productId + ' image', 'uploading image...');
        });
      });

      $('#reset-demo').addEventListener('click', function () {
        if (!window.confirm('reset the demo? every order goes away and stock returns to 12 and 12.')) return;
        state = freshState();
        draft = blankDraft();
        try { window.localStorage.removeItem(STORE_KEY); } catch (err) {}
        lookupRef = null; lastRef = null;
        resetFormFields();
        commit();
        closeAdmin();
        showPublic('order');
        toast('demo reset. the batch is full again.', 'good');
      });

      // demonstration controls
      $('#dev-toggle').addEventListener('click', function () {
        var open = $('#dev-panel').hidden;
        $('#dev-panel').hidden = !open;
        $('#dev-toggle').setAttribute('aria-expanded', String(open));
      });

      $('#dev-panel').addEventListener('click', function (e) {
        var skip = e.target.closest('[data-skip]');
        if (skip) {
          var h = Number(skip.getAttribute('data-skip'));
          state.clockOffset = h === 0 ? 0 : (state.clockOffset || 0) + h * HOUR;
          commit();
          refreshLookup();
          toast(h === 0 ? 'demo clock reset.' : 'demo clock moved forward ' + h + ' hours.', 'good');
          return;
        }
        if (e.target.id === 'dev-expired') {
          try {
            var o = placeOrder(state, {
              items: (function () { var it = {}; PRODUCTS.forEach(function (p) { it[p.id] = 0; }); it[PRODUCTS[0].id] = 1; return it; })(),
              name: 'demo expired order',
              phone: '09170000000',
              method: 'pickup',
              payment: 'gcash',
              demo: true
            }, { now: now(state) - 80 * HOUR });
            commit();
            toast('made ' + o.ref + ' with phone 09170000000. its cancel window is already over.', 'good');
          } catch (err) { toast(err.userMessage || 'could not make that order.', 'bad'); }
          return;
        }
        if (e.target.id === 'dev-sellout') {
          var stock = stockMap(state);
          var items = {};
          var any = 0;
          PRODUCTS.forEach(function (p) { items[p.id] = stock[p.id]; any += stock[p.id]; });
          if (!any) { toast('the batch is already sold out.', 'bad'); return; }
          try {
            placeOrder(state, {
              items: items, name: 'demo bulk buyer', phone: '09180000000',
              method: 'pickup', payment: 'gcash', demo: true
            });
            commit();
            toast('batch sold out. the store stays open and the products stay visible.', 'good');
          } catch (err2) { toast(err2.userMessage || 'could not sell out the batch.', 'bad'); }
          return;
        }
      });

      // escape closes the drawer
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !$('#admin').hidden) closeAdmin();
        if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          openAdmin();
        }
      });

      // pressing enter inside a wizard step advances instead of submitting early
      $('#order-form').addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        if (e.target.tagName === 'TEXTAREA') return;
        if (step < 4) { e.preventDefault(); goStep(step + 1); }
      });
    }

    function batchUnavailableToast() {
      toast(currentSoldOut() && !catalogLoading() && !catalogUnavailable()
        ? 'this batch is sold out. the next batch opens soon.'
        : 'this batch is not available right now.', 'bad');
    }

    function startOrder() {
      if (!currentCanOrder()) { batchUnavailableToast(); return; }
      enterWizard();
      goStep(1, { skipValidation: true });
    }

    /**
     * A bottle card opens the same wizard with that bottle already chosen.
     * It never clears a quantity the customer already picked.
     */
    function startProductOrder(productId) {
      var product = productById(productId);
      if (!product) { toast('that bottle is not available.', 'bad'); return; }
      if (!currentCanOrder()) { batchUnavailableToast(); return; }
      var stock = currentStock();
      if ((stock[product.id] || 0) <= 0) { toast(product.name + ' is sold out.', 'bad'); return; }
      if ((draft.items[product.id] || 0) === 0) draft.items[product.id] = 1;
      enterWizard();
      goStep(1, { skipValidation: true });
    }

    function resetFormFields() {
      $('#f-name').value = '';
      $('#f-phone').value = '';
      $('#f-occupation').value = '';
      $('#f-address').value = '';
      $('#f-landmark').value = '';
      $('#f-note').value = '';
      $('#f-receipt').value = '';
      $('#up-name').textContent = 'no file chosen';
      $('#up-state').hidden = true;
      $('#receipt-prev').hidden = true;
      $('#pin-line').textContent = 'no pin placed yet.';
      $('#pin-line').classList.remove('is-set');
      $('#clear-pin').hidden = true;
      if (marker && map) { map.removeLayer(marker); marker = null; }
      var maxim = $('input[name="method"][value="maxim"]');
      if (maxim) maxim.checked = true;
      $('#maxim-block').hidden = false;
      $('#pickup-block').hidden = true;
      var gcash = $('input[name="payment"][value="gcash"]');
      if (gcash) gcash.checked = true;
      clearErrs();
    }

    function submit() {
      if (submitting) return;
      var btn = $('#submit-order');

      // re-run every gate, because stock can move while a form sits open
      if (!validateStep(1)) { goStep(1, { skipValidation: true }); return; }
      if (!validateStep(2)) { goStep(2, { skipValidation: true }); return; }
      if (!validateStep(3)) { goStep(3, { skipValidation: true }); return; }
      if (!validateStep(4)) { goStep(4, { skipValidation: true }); return; }

      submitting = true;
      btn.disabled = true;
      btn.classList.add('is-busy');
      btn.textContent = 'reserving your bottles...';

      // one frame so the pending state actually paints before the work
      setTimeout(function () {
        if (liveMode) {
          var payload = {
            clientToken: draft.clientToken,
            order: {
              items: draft.items,
              name: draft.name,
              occupation: draft.occupation,
              phone: draft.phone,
              method: draft.method,
              address: draft.address,
              landmark: draft.landmark,
              note: draft.note,
              lat: draft.lat,
              lng: draft.lng,
              payment: draft.payment,
              receipt: draft.receipt
            }
          };
          apiRequest('create', payload).then(function (data) {
            applyRemoteSnapshot(data);
            draft = blankDraft();
            resetFormFields();
            showConfirmation(data.order);
          }).catch(function (err) {
            setErr('err-receipt', err.message || 'we could not save that order.');
            toast(err.message || 'we could not save that order.', 'bad');
          }).finally(function () {
            submitting = false;
            btn.disabled = false;
            btn.classList.remove('is-busy');
            btn.textContent = 'place pre-order';
          });
          return;
        }
        try {
          var order = placeOrder(state, draft);
          persist();
          draft = blankDraft();
          resetFormFields();
          render();
          showConfirmation(order);
        } catch (err) {
          setErr('err-receipt', err.userMessage || 'we could not save that order.');
          toast(err.userMessage || 'we could not save that order.', 'bad');
          render();
        } finally {
          submitting = false;
          btn.disabled = false;
          btn.classList.remove('is-busy');
          btn.textContent = 'place pre-order';
        }
      }, 60);
    }

    function copyText(text) {
      var done = function () { toast('reference copied. save it somewhere safe.', 'good'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { legacyCopy(text, done); });
      } else {
        legacyCopy(text, done);
      }
    }

    function legacyCopy(text, done) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('copy the reference by hand: ' + text, 'bad'); }
      document.body.removeChild(ta);
    }

    /* ---------- go ---------- */

    renderStatic();
    bind();
    render();
    goStep(1, { skipValidation: true, focus: false });
    enterPublicFromLocation({ focus: false });
    runBoot();

    if (liveMode) {
      if (!liveConfigured()) {
        remoteReady = false;
        remoteFailed = true;
        render();
        toast('the live store needs its Supabase public configuration.', 'bad');
      } else {
        apiRequest('catalog').then(applyRemoteSnapshot).catch(function (err) {
          remoteReady = false;
          remoteFailed = true;
          render();
          toast(err.message || 'the live stock could not load. try again later.', 'bad');
        });
      }
    }

    if (wantsAdmin()) openAdmin();

    // handy for manual poking in the console during a demo
    window.__brew = {
      get state() { return state; },
      logic: logic,
      render: render,
      persist: persist
    };
  }

  logic.mount = mount;
  return logic;
});
