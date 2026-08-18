import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.0';

const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const allowedOrigins = (Deno.env.get('AQURYU_ALLOWED_ORIGINS') || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Json = Record<string, unknown>;

function corsHeaders(request: Request) {
  const origin = request.headers.get('origin') || '';
  const allowed = allowedOrigins.length === 0 || allowedOrigins.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? (origin || '*') : 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function response(request: Request, status: number, body: Json) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function fail(message: string): never {
  throw new Error(message);
}

const customerErrors = [
  'add at least one bottle.',
  'choose a real number of bottles.',
  'enter a landmark a rider can find.',
  'enter a philippine mobile number like 09171234567.',
  'enter your complete address.',
  'enter your full name.',
  'no order matches that reference and phone number.',
  'no order matches that reference and phone number. check both and try again.',
  'save the receipt as a jpg, png, or webp image and try again.',
  'the compressed receipt is over 3 mb. choose a smaller image.',
  'the order token is invalid. refresh the page and try again.',
  'too many requests from this connection. wait and try again.',
  'the requested stock is no longer available. lower the amount.',
  'this batch has closed. the next batch drops monday.',
  'this order is already cancelled.',
  'cancellation has closed for this order. message us if you need help.',
  'upload your payment receipt.',
];

function publicError(message: string) {
  const normalized = message.replace(/^.*P0001:\s*/i, '').trim();
  if (customerErrors.includes(normalized)) return normalized;
  if (message.includes('duplicate key')) return 'we could not create a unique order reference. try again.';
  return 'the order service could not complete that request. try again.';
}

function normalizePhone(value: unknown) {
  let digits = String(value || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('63') && digits.length === 12) digits = `0${digits.slice(2)}`;
  if (digits.startsWith('9') && digits.length === 10) digits = `0${digits}`;
  if (!/^09[0-9]{9}$/.test(digits)) fail('enter a philippine mobile number like 09171234567.');
  return digits;
}

function normalizeRef(value: unknown) {
  const compact = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = compact.startsWith('AQ') ? compact.slice(2) : compact;
  return `AQ-${body}`;
}

async function clientHash(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0].trim();
  const address = forwarded || request.headers.get('cf-connecting-ip') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

async function enforceRateLimit(request: Request, action: string) {
  const limits: Record<string, number> = { create: 10, lookup: 60, cancel: 30 };
  const limit = limits[action];
  if (!limit) return;
  const { data, error } = await supabase.rpc('brew_check_rate_limit', {
    p_client_hash: await clientHash(request),
    p_action: action,
    p_limit: limit,
  });
  if (error) throw error;
  if (!data) fail('too many requests from this connection. wait and try again.');
}

function randomRef() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const values = crypto.getRandomValues(new Uint8Array(6));
  return `AQ-${Array.from(values, (value) => alphabet[value % alphabet.length]).join('')}`;
}

function validateCreate(body: Json) {
  const raw = (body.order || {}) as Json;
  const name = String(raw.name || '').trim();
  if (name.length < 2 || name.length > 120) fail('enter your full name.');

  const method = raw.method === 'pickup' ? 'pickup' : 'maxim';
  const address = String(raw.address || '').trim();
  const landmark = String(raw.landmark || '').trim();
  if (method === 'maxim' && address.length < 8) fail('enter your complete address.');
  if (method === 'maxim' && landmark.length < 2) fail('enter a landmark a rider can find.');

  const items = (raw.items || {}) as Json;
  const cleanItems: Record<string, number> = {};
  for (const id of ['black', 'latte']) {
    const quantity = Number(items[id] || 0);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 12) fail('choose a real number of bottles.');
    cleanItems[id] = quantity;
  }
  if (cleanItems.black + cleanItems.latte < 1) fail('add at least one bottle.');

  if (!raw.receipt || typeof raw.receipt !== 'object') fail('upload your payment receipt.');
  const clientToken = String(body.clientToken || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientToken)) {
    fail('the order token is invalid. refresh the page and try again.');
  }

  return {
    clientToken,
    ref: randomRef(),
    name,
    phone: normalizePhone(raw.phone),
    method,
    address: method === 'maxim' ? address : '',
    landmark: method === 'maxim' ? landmark : '',
    note: method === 'maxim' ? String(raw.note || '').trim().slice(0, 300) : '',
    lat: typeof raw.lat === 'number' ? raw.lat : null,
    lng: typeof raw.lng === 'number' ? raw.lng : null,
    payment: raw.payment === 'gotyme' ? 'gotyme' : 'gcash',
    items: cleanItems,
    receipt: raw.receipt as Json,
  };
}

function decodeReceipt(receipt: Json) {
  const dataUrl = String(receipt.dataUrl || '');
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) fail('save the receipt as a jpg, png, or webp image and try again.');
  const binary = atob(match[2]);
  if (binary.length > 3 * 1024 * 1024) fail('the compressed receipt is over 3 mb. choose a smaller image.');
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const extension = match[1] === 'image/png' ? 'png' : match[1] === 'image/webp' ? 'webp' : 'jpg';
  return { bytes, contentType: match[1], extension };
}

async function catalog() {
  const { data, error } = await supabase.rpc('brew_catalog');
  if (error) throw error;
  return data as Json;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method !== 'POST') return response(request, 405, { error: 'use a post request.' });

  const origin = request.headers.get('origin') || '';
  if (allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
    return response(request, 403, { error: 'this site cannot use the order service.' });
  }
  if (!supabaseUrl || !serviceRoleKey) return response(request, 503, { error: 'the order service is not configured.' });

  try {
    const body = await request.json() as Json;
    const action = String(body.action || '');

    if (action === 'catalog') return response(request, 200, await catalog());

    await enforceRateLimit(request, action);

    if (action === 'lookup') {
      const { data, error } = await supabase.rpc('brew_lookup_order', {
        p_ref: normalizeRef(body.ref),
        p_phone: normalizePhone(body.phone),
      });
      if (error) throw error;
      return response(request, 200, { order: data, ...(await catalog()) });
    }

    if (action === 'cancel') {
      const { data, error } = await supabase.rpc('brew_cancel_order', {
        p_ref: normalizeRef(body.ref),
        p_phone: normalizePhone(body.phone),
      });
      if (error) throw error;
      return response(request, 200, { order: data, ...(await catalog()) });
    }

    if (action === 'create') {
      const order = validateCreate(body);
      const receipt = decodeReceipt(order.receipt);
      const receiptPath = `${order.clientToken}/receipt.${receipt.extension}`;
      const upload = await supabase.storage.from('brew-receipts').upload(receiptPath, receipt.bytes, {
        contentType: receipt.contentType,
        upsert: false,
      });
      if (upload.error && !upload.error.message.toLowerCase().includes('already exists')) throw upload.error;

      const { receipt: _receipt, ...databaseOrder } = order;
      let reserve = await supabase.rpc('brew_reserve_order', { p_data: { ...databaseOrder, receiptPath } });
      if (reserve.error && upload.error?.message.toLowerCase().includes('already exists')) {
        const existing = await supabase
          .from('brew_orders')
          .select('id')
          .eq('client_token', order.clientToken)
          .maybeSingle();
        if (existing.data?.id) {
          reserve = await supabase.rpc('brew_order_payload', { p_order_id: existing.data.id });
        }
      }
      if (reserve.error) {
        if (!upload.error) await supabase.storage.from('brew-receipts').remove([receiptPath]);
        throw reserve.error;
      }
      return response(request, 201, { order: reserve.data, ...(await catalog()) });
    }

    return response(request, 400, { error: 'choose a valid order action.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'the order service could not complete that request.';
    const safe = publicError(message);
    console.error(JSON.stringify({ event: 'brew_order_error', message }));
    return response(request, 400, { error: safe });
  }
});
