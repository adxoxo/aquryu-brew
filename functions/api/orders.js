const CUSTOMER_ERRORS = new Set([
  'another batch already uses that release date.',
  'choose a release time within one year.',
  'choose both a release time and a pre-order close time.',
  'the pre-order close time must come before the release time.',
  'the pre-order close time must be in the future.',
  'the pre-order close time must be in the future. to stop sales now, set the stock to the reserved count.',
  'add at least one bottle.',
  'cancellation has closed for this order. message us if you need help.',
  'choose a real number of bottles.',
  'choose a jpg, png, or webp product image.',
  'choose a valid order reference.',
  'choose a valid payment status.',
  'choose a valid product.',
  'enter each price as a whole peso amount from 1 to 10000.',
  'enter each stock count as a whole number from 0 to 999.',
  'enter your Supabase email and password.',
  'no order matches that reference.',
  'stock cannot go below the bottles already reserved.',
  'enter a landmark a rider can find.',
  'enter a philippine mobile number like 09171234567.',
  'enter your complete address.',
  'enter your name or nickname.',
  'no order matches that reference and phone number.',
  'no order matches that reference and phone number. check both and try again.',
  'save the receipt as a jpg, png, or webp image and try again.',
  'the compressed receipt is over 3 mb. choose a smaller image.',
  'the product image could not be saved.',
  'the product image is over 3 mb. choose a smaller image.',
  'the product prices could not be loaded.',
  'the product prices could not be saved.',
  'the order token is invalid. refresh the page and try again.',
  'the requested stock is no longer available. lower the amount.',
  'this batch has closed. the next batch opens soon.',
  'this order is already cancelled.',
  'this Supabase account does not have admin access.',
  'too many requests from this connection. wait and try again.',
  'upload your payment receipt.',
]);

function json(status, body, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function publicError(message) {
  const normalized = String(message || '').replace(/^.*P0001:\s*/i, '').trim();
  if (CUSTOMER_ERRORS.has(normalized)) return normalized;
  if (normalized.includes('duplicate key')) return 'we could not create a unique order reference. try again.';
  return 'the order service could not complete that request. try again.';
}

function normalizePhone(value) {
  let digits = String(value || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('63') && digits.length === 12) digits = `0${digits.slice(2)}`;
  if (digits.startsWith('9') && digits.length === 10) digits = `0${digits}`;
  if (!/^09[0-9]{9}$/.test(digits)) fail('enter a philippine mobile number like 09171234567.');
  return digits;
}

function normalizeRef(value) {
  const compact = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return `AQ-${compact.startsWith('AQ') ? compact.slice(2) : compact}`;
}

function randomRef() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const values = crypto.getRandomValues(new Uint8Array(6));
  return `AQ-${Array.from(values, (value) => alphabet[value % alphabet.length]).join('')}`;
}

function validateCreate(body) {
  const raw = body.order || {};
  const name = String(raw.name || '').trim();
  if (name.length < 2 || name.length > 120) fail('enter your name or nickname.');
  const method = raw.method === 'pickup' ? 'pickup' : 'maxim';
  const address = String(raw.address || '').trim();
  const landmark = String(raw.landmark || '').trim();
  if (method === 'maxim' && address.length < 8) fail('enter your complete address.');
  if (method === 'maxim' && landmark.length < 2) fail('enter a landmark a rider can find.');
  const items = {};
  for (const id of ['black', 'latte']) {
    const quantity = Number((raw.items || {})[id] || 0);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 12) fail('choose a real number of bottles.');
    items[id] = quantity;
  }
  if (items.black + items.latte < 1) fail('add at least one bottle.');
  if (!raw.receipt || typeof raw.receipt !== 'object') fail('upload your payment receipt.');
  const clientToken = String(body.clientToken || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientToken)) {
    fail('the order token is invalid. refresh the page and try again.');
  }
  return {
    clientToken,
    ref: randomRef(),
    name,
    occupation: String(raw.occupation || '').trim().slice(0, 80),
    phone: normalizePhone(raw.phone),
    method,
    address: method === 'maxim' ? address : '',
    landmark: method === 'maxim' ? landmark : '',
    note: method === 'maxim' ? String(raw.note || '').trim().slice(0, 300) : '',
    lat: typeof raw.lat === 'number' ? raw.lat : null,
    lng: typeof raw.lng === 'number' ? raw.lng : null,
    payment: raw.payment === 'gotyme' ? 'gotyme' : 'gcash',
    items,
    receipt: raw.receipt,
  };
}

function decodeReceipt(receipt) {
  const match = String(receipt.dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) fail('save the receipt as a jpg, png, or webp image and try again.');
  const binary = atob(match[2]);
  if (binary.length > 3 * 1024 * 1024) fail('the compressed receipt is over 3 mb. choose a smaller image.');
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const extension = match[1] === 'image/png' ? 'png' : match[1] === 'image/webp' ? 'webp' : 'jpg';
  return { bytes, contentType: match[1], extension };
}

function serviceHeaders(env) {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.supabase_service;
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
}

async function rpc(env, name, body = {}) {
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: serviceHeaders(env),
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || 'database request failed');
  return data;
}

async function requestHash(request, scope = '') {
  const address = request.headers.get('CF-Connecting-IP') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${address}:${scope}`));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

async function enforceRateLimit(request, env, action) {
  const limits = { create: 10, lookup: 60, cancel: 30 };
  if (!limits[action]) return;
  const allowed = await rpc(env, 'brew_check_rate_limit', {
    p_client_hash: await requestHash(request),
    p_action: action,
    p_limit: limits[action],
  });
  if (!allowed) fail('too many requests from this connection. wait and try again.');
}

async function catalog(env) {
  const data = await rpc(env, 'brew_catalog');
  data.products = (data.products || []).map((product) => ({
    ...product,
    imageUrl: `/api/orders?asset=product&id=${encodeURIComponent(product.id)}`,
  }));
  return data;
}

function getCookie(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : '';
}

function adminCookie(value, maxAge) {
  return `aquryu_admin_access=${encodeURIComponent(value)}; Path=/api/orders; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function authKey(env) {
  return env.SUPABASE_ANON_KEY || env.supabase_anon;
}

async function adminLogin(env, email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const allowedEmail = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!normalizedEmail || !password) fail('enter your Supabase email and password.');
  if (!allowedEmail || normalizedEmail !== allowedEmail) fail('this Supabase account does not have admin access.', 403);
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const anonKey = authKey(env);
  if (!anonKey) fail('the admin service is not configured.', 503);
  const response = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: normalizedEmail, password: String(password) }),
  });
  const session = await response.json().catch(() => ({}));
  if (!response.ok || !session.access_token) return null;
  if (String(session.user?.email || '').toLowerCase() !== allowedEmail) return null;
  return session;
}

async function adminUser(request, env) {
  const token = getCookie(request, 'aquryu_admin_access');
  const anonKey = authKey(env);
  if (!token || !anonKey) return null;
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const response = await fetch(`${projectUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => ({}));
  const allowedEmail = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  return String(user.email || '').toLowerCase() === allowedEmail ? user : null;
}

async function productRows(env) {
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const response = await fetch(`${projectUrl}/rest/v1/brew_products?id=in.(black,latte)&select=id,name,price_php,size_label,blurb,weekly_capacity,active`, {
    headers: serviceHeaders(env),
  });
  const rows = await response.json().catch(() => []);
  if (!response.ok || !Array.isArray(rows) || rows.length !== 2) fail('the product prices could not be loaded.');
  return rows;
}

async function updatePrices(env, body) {
  const prices = body.prices || {};
  const rows = await productRows(env);
  for (const row of rows) {
    const price = Number(prices[row.id]);
    if (!Number.isInteger(price) || price < 1 || price > 10000) fail('enter each price as a whole peso amount from 1 to 10000.');
    row.price_php = price;
  }
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const response = await fetch(`${projectUrl}/rest/v1/brew_products?on_conflict=id`, {
    method: 'POST',
    headers: {
      ...serviceHeaders(env),
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!response.ok) fail('the product prices could not be saved.');
  return catalog(env);
}

function decodeProductImage(body) {
  const match = String(body.imageDataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) fail('choose a jpg, png, or webp product image.');
  const binary = atob(match[2]);
  if (binary.length > 3 * 1024 * 1024) fail('the product image is over 3 mb. choose a smaller image.');
  return {
    bytes: Uint8Array.from(binary, (character) => character.charCodeAt(0)),
    contentType: match[1],
  };
}

async function uploadProductImage(env, body) {
  const productId = String(body.productId || '');
  if (!['black', 'latte'].includes(productId)) fail('choose a valid product.');
  const image = decodeProductImage(body);
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const response = await fetch(`${projectUrl}/storage/v1/object/brew-product-images/${productId}`, {
    method: 'POST',
    headers: {
      ...serviceHeaders(env),
      'Content-Type': image.contentType,
      'x-upsert': 'true',
    },
    body: image.bytes,
  });
  if (!response.ok) fail('the product image could not be saved.');
  return { productId, imageUrl: `/api/orders?asset=product&id=${productId}&v=${Date.now()}` };
}

function adminRef(value) {
  const ref = normalizeRef(value);
  if (!/^AQ-[2-9A-HJ-NP-Z]{6}$/.test(ref)) fail('choose a valid order reference.');
  return ref;
}

async function adminOverview(env, body) {
  const limit = Number(body.limit);
  return rpc(env, 'brew_admin_overview', {
    p_limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, 500) : 100,
  });
}

async function setCapacity(env, body) {
  const raw = body.stock || {};
  const stock = {};
  for (const id of ['black', 'latte']) {
    if (raw[id] === undefined || raw[id] === null || raw[id] === '') continue;
    const count = Number(raw[id]);
    if (!Number.isInteger(count) || count < 0 || count > 999) {
      fail('enter each stock count as a whole number from 0 to 999.');
    }
    stock[id] = count;
  }
  if (!Object.keys(stock).length) fail('enter each stock count as a whole number from 0 to 999.');
  const data = await rpc(env, 'brew_admin_set_capacity', { p_capacity: stock });
  data.products = (data.products || []).map((product) => ({
    ...product,
    imageUrl: `/api/orders?asset=product&id=${encodeURIComponent(product.id)}`,
  }));
  return data;
}

/** the release time and the pre-order close time of the current batch */
async function setBatchDates(env, body) {
  const readyAt = Number(body.readyAt);
  const closeAt = Number(body.closeAt);
  if (!Number.isFinite(readyAt) || !Number.isFinite(closeAt)) {
    fail('choose both a release time and a pre-order close time.');
  }
  if (closeAt >= readyAt) fail('the pre-order close time must come before the release time.');
  if (closeAt <= Date.now()) fail('the pre-order close time must be in the future.');
  const data = await rpc(env, 'brew_admin_set_batch_dates', {
    p_ready_at: new Date(readyAt).toISOString(),
    p_close_at: new Date(closeAt).toISOString(),
  });
  data.products = (data.products || []).map((product) => ({
    ...product,
    imageUrl: `/api/orders?asset=product&id=${encodeURIComponent(product.id)}`,
  }));
  return data;
}

async function setPaymentStatus(env, body) {
  return rpc(env, 'brew_admin_set_payment_status', {
    p_ref: adminRef(body.ref),
    p_status: String(body.paymentStatus || ''),
  });
}

async function adminCancel(env, body) {
  return rpc(env, 'brew_admin_cancel_order', { p_ref: adminRef(body.ref) });
}

/** the receipt bucket stays private. only a signed-in admin reads through here. */
async function receiptImage(request, env) {
  if (!(await adminUser(request, env))) return json(401, { error: 'sign in to use the admin page.' });
  const ref = normalizeRef(new URL(request.url).searchParams.get('ref') || '');
  if (!/^AQ-[2-9A-HJ-NP-Z]{6}$/.test(ref)) return json(404, { error: 'receipt not found.' });
  const path = await rpc(env, 'brew_admin_receipt_path', { p_ref: ref });
  if (!path) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const encoded = String(path).split('/').map(encodeURIComponent).join('/');
  const response = await fetch(`${projectUrl}/storage/v1/object/authenticated/brew-receipts/${encoded}`, {
    headers: serviceHeaders(env),
  });
  if (!response.ok) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(response.body, {
    status: 200,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'image/jpeg',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}

async function productImage(request, env) {
  const id = new URL(request.url).searchParams.get('id');
  if (!['black', 'latte'].includes(id)) return json(404, { error: 'image not found.' });
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const response = await fetch(`${projectUrl}/storage/v1/object/authenticated/brew-product-images/${id}`, {
    headers: serviceHeaders(env),
  });
  if (!response.ok) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(response.body, {
    status: 200,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'image/jpeg',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequestPost({ request, env }) {
  const projectUrl = env.SUPABASE_URL || env.supabase_project_url;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.supabase_service;
  if (!projectUrl || !serviceKey) {
    return json(503, { error: 'the order service is not configured.' });
  }
  try {
    const body = await request.json();
    const action = String(body.action || '');
    if (action === 'catalog') return json(200, await catalog(env));
    if (action === 'adminLogin') {
      await enforceRateLimit(request, env, 'lookup');
      const session = await adminLogin(env, body.email, body.password);
      if (!session) return json(401, { error: 'the Supabase email or password is incorrect.' });
      return json(200, { authenticated: true, email: session.user.email }, {
        'Set-Cookie': adminCookie(session.access_token, Number(session.expires_in) || 3600),
      });
    }
    if (action === 'adminLogout') {
      return json(200, { authenticated: false }, { 'Set-Cookie': adminCookie('', 0) });
    }
    if (action === 'adminSession') {
      const user = await adminUser(request, env);
      return user
        ? json(200, { authenticated: true, email: user.email, ...(await catalog(env)) })
        : json(401, { error: 'sign in to use the admin page.' });
    }
    const adminActions = [
      'adminUpdatePrices',
      'adminUploadImage',
      'adminOverview',
      'adminSetCapacity',
      'adminSetBatchDates',
      'adminSetPaymentStatus',
      'adminCancelOrder',
    ];
    if (adminActions.includes(action)) {
      if (!(await adminUser(request, env))) return json(401, { error: 'sign in to use the admin page.' });
      if (action === 'adminUpdatePrices') return json(200, await updatePrices(env, body));
      if (action === 'adminUploadImage') return json(200, await uploadProductImage(env, body));
      if (action === 'adminOverview') return json(200, await adminOverview(env, body));
      if (action === 'adminSetCapacity') {
        const catalogData = await setCapacity(env, body);
        return json(200, { ...catalogData, overview: await adminOverview(env, body) });
      }
      if (action === 'adminSetBatchDates') {
        const catalogData = await setBatchDates(env, body);
        return json(200, { ...catalogData, overview: await adminOverview(env, body) });
      }
      if (action === 'adminSetPaymentStatus') {
        const order = await setPaymentStatus(env, body);
        return json(200, { order, overview: await adminOverview(env, body) });
      }
      const cancelled = await adminCancel(env, body);
      return json(200, { order: cancelled, ...(await catalog(env)), overview: await adminOverview(env, body) });
    }
    await enforceRateLimit(request, env, action);
    if (action === 'lookup') {
      const order = await rpc(env, 'brew_lookup_order', {
        p_ref: normalizeRef(body.ref),
        p_phone: normalizePhone(body.phone),
      });
      return json(200, { order, ...(await catalog(env)) });
    }
    if (action === 'cancel') {
      const order = await rpc(env, 'brew_cancel_order', {
        p_ref: normalizeRef(body.ref),
        p_phone: normalizePhone(body.phone),
      });
      return json(200, { order, ...(await catalog(env)) });
    }
    if (action === 'create') {
      const order = validateCreate(body);
      const receipt = decodeReceipt(order.receipt);
      const receiptPath = `${order.clientToken}/receipt.${receipt.extension}`;
      const uploadResponse = await fetch(`${projectUrl}/storage/v1/object/brew-receipts/${receiptPath}`, {
        method: 'POST',
        headers: {
          ...serviceHeaders(env),
          'Content-Type': receipt.contentType,
          'x-upsert': 'false',
        },
        body: receipt.bytes,
      });
      const uploadConflict = uploadResponse.status === 400 || uploadResponse.status === 409;
      if (!uploadResponse.ok && !uploadConflict) fail('the receipt could not be stored. try again.');
      const { receipt: _receipt, ...databaseOrder } = order;
      try {
        const savedOrder = await rpc(env, 'brew_reserve_order', {
          p_data: { ...databaseOrder, receiptPath },
        });
        return json(201, { order: savedOrder, ...(await catalog(env)) });
      } catch (error) {
        if (uploadResponse.ok) {
          await fetch(`${projectUrl}/storage/v1/object/brew-receipts/${receiptPath}`, {
            method: 'DELETE',
            headers: serviceHeaders(env),
          });
        }
        throw error;
      }
    }
    return json(400, { error: 'choose a valid order action.' });
  } catch (error) {
    console.error(JSON.stringify({ event: 'brew_order_error', message: String(error?.message || error) }));
    return json(Number(error?.status) || 400, { error: publicError(error?.message) });
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get('asset') === 'product') return productImage(request, env);
  if (url.searchParams.get('asset') === 'receipt') return receiptImage(request, env);
  return json(405, { error: 'use a post request.' });
}
