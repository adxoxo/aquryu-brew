create extension if not exists pgcrypto;

create table if not exists public.brew_products (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  name text not null,
  price_php integer not null check (price_php > 0),
  size_label text not null,
  blurb text not null,
  weekly_capacity integer not null default 12 check (weekly_capacity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brew_batches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  ready_at timestamptz not null,
  close_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  check (close_at < ready_at)
);

create table if not exists public.brew_batch_products (
  batch_id uuid not null references public.brew_batches(id) on delete restrict,
  product_id text not null references public.brew_products(id) on delete restrict,
  capacity integer not null check (capacity >= 0),
  reserved integer not null default 0 check (reserved >= 0 and reserved <= capacity),
  primary key (batch_id, product_id)
);

create table if not exists public.brew_orders (
  id uuid primary key default gen_random_uuid(),
  client_token uuid not null unique,
  ref text not null unique check (ref ~ '^AQ-[2-9A-HJ-NP-Z]{6}$'),
  batch_id uuid not null references public.brew_batches(id) on delete restrict,
  customer_name text not null,
  phone text not null check (phone ~ '^09[0-9]{9}$'),
  delivery_method text not null check (delivery_method in ('maxim', 'pickup')),
  address text not null default '',
  landmark text not null default '',
  delivery_note text not null default '',
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  payment_method text not null check (payment_method in ('gcash', 'gotyme')),
  receipt_path text,
  payment_status text not null default 'receipt_pending' check (payment_status in ('receipt_pending', 'verified', 'rejected')),
  status text not null default 'reserved' check (status in ('reserved', 'cancelled')),
  total_php integer not null check (total_php > 0),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by text check (cancelled_by in ('customer', 'admin')),
  check (
    delivery_method = 'pickup'
    or (length(address) >= 8 and length(landmark) >= 2)
  )
);

create index if not exists brew_orders_lookup_idx on public.brew_orders (ref, phone);
create index if not exists brew_orders_batch_status_idx on public.brew_orders (batch_id, status);

create table if not exists public.brew_order_items (
  order_id uuid not null references public.brew_orders(id) on delete restrict,
  product_id text not null references public.brew_products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price_php integer not null check (unit_price_php > 0),
  primary key (order_id, product_id)
);

create table if not exists public.brew_request_limits (
  client_hash text not null,
  action text not null check (action in ('create', 'lookup', 'cancel')),
  window_start timestamptz not null,
  request_count integer not null default 1 check (request_count > 0),
  primary key (client_hash, action, window_start)
);

alter table public.brew_products enable row level security;
alter table public.brew_batches enable row level security;
alter table public.brew_batch_products enable row level security;
alter table public.brew_orders enable row level security;
alter table public.brew_order_items enable row level security;
alter table public.brew_request_limits enable row level security;

insert into public.brew_products (id, name, price_php, size_label, blurb, weekly_capacity)
values
  ('black', 'black', 95, '350 ml', 'straight cold brew. no sugar, no milk, nothing to soften it.', 12),
  ('latte', 'latte', 110, '350 ml', 'cold brew with milk. smoother to drink and still strong enough to matter.', 12)
on conflict (id) do update set
  name = excluded.name,
  price_php = excluded.price_php,
  size_label = excluded.size_label,
  blurb = excluded.blurb,
  weekly_capacity = excluded.weekly_capacity,
  updated_at = now();

create or replace function public.brew_ensure_current_batch()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_local_date date;
  v_days integer;
  v_ready_local timestamp;
  v_ready timestamptz;
begin
  select id into v_batch_id
  from public.brew_batches
  where status = 'open' and close_at > now()
  order by ready_at
  limit 1;

  if v_batch_id is not null then
    return v_batch_id;
  end if;

  v_local_date := (now() at time zone 'Asia/Manila')::date;
  v_days := (8 - extract(dow from v_local_date)::integer) % 7;
  if v_days = 0 then v_days := 7; end if;
  v_ready_local := (v_local_date + v_days) + time '08:00';
  v_ready := v_ready_local at time zone 'Asia/Manila';

  insert into public.brew_batches (code, ready_at, close_at)
  values ('batch-' || to_char(v_ready_local, 'YYYYMMDD'), v_ready, v_ready - interval '12 hours')
  on conflict (code) do update set status = 'open'
  returning id into v_batch_id;

  insert into public.brew_batch_products (batch_id, product_id, capacity)
  select v_batch_id, id, weekly_capacity
  from public.brew_products
  where active
  on conflict (batch_id, product_id) do nothing;

  return v_batch_id;
end;
$$;

create or replace function public.brew_order_payload(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ref', o.ref,
    'name', o.customer_name,
    'phone', o.phone,
    'items', coalesce((
      select jsonb_object_agg(oi.product_id, oi.quantity)
      from public.brew_order_items oi
      where oi.order_id = o.id
    ), '{}'::jsonb),
    'total', o.total_php,
    'method', o.delivery_method,
    'address', o.address,
    'landmark', o.landmark,
    'note', o.delivery_note,
    'lat', o.latitude,
    'lng', o.longitude,
    'payment', o.payment_method,
    'receipt', case when o.receipt_path is null then null else jsonb_build_object('stored', true) end,
    'paymentStatus', o.payment_status,
    'status', o.status,
    'createdAt', extract(epoch from o.created_at) * 1000,
    'cancelledAt', case when o.cancelled_at is null then null else extract(epoch from o.cancelled_at) * 1000 end,
    'cancelledBy', o.cancelled_by,
    'cancelDeadline', extract(epoch from least(o.created_at + interval '72 hours', b.close_at)) * 1000,
    'canCancel', o.status = 'reserved' and now() < least(o.created_at + interval '72 hours', b.close_at)
  )
  from public.brew_orders o
  join public.brew_batches b on b.id = o.batch_id
  where o.id = p_order_id;
$$;

create or replace function public.brew_catalog()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
begin
  v_batch_id := public.brew_ensure_current_batch();
  return (
    select jsonb_build_object(
      'batch', jsonb_build_object(
        'code', b.code,
        'readyAt', extract(epoch from b.ready_at) * 1000,
        'closeAt', extract(epoch from b.close_at) * 1000
      ),
      'stock', coalesce((
        select jsonb_object_agg(bp.product_id, bp.capacity - bp.reserved)
        from public.brew_batch_products bp
        where bp.batch_id = b.id
      ), '{}'::jsonb),
      'products', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'price', p.price_php,
          'size', p.size_label,
          'blurb', p.blurb
        ) order by p.id)
        from public.brew_products p
        where p.active
      ), '[]'::jsonb)
    )
    from public.brew_batches b
    where b.id = v_batch_id
  );
end;
$$;

create or replace function public.brew_reserve_order(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_order_id uuid;
  v_existing_id uuid;
  v_product record;
  v_qty integer;
  v_count integer := 0;
  v_total integer := 0;
begin
  select id into v_existing_id
  from public.brew_orders
  where client_token = (p_data->>'clientToken')::uuid;
  if v_existing_id is not null then
    return public.brew_order_payload(v_existing_id);
  end if;

  v_batch_id := public.brew_ensure_current_batch();

  if exists (
    select 1 from public.brew_batches
    where id = v_batch_id and (status <> 'open' or close_at <= now())
  ) then
    raise exception using errcode = 'P0001', message = 'this batch has closed. the next batch drops monday.';
  end if;

  for v_product in
    select p.id, p.price_php, bp.capacity, bp.reserved
    from public.brew_products p
    join public.brew_batch_products bp on bp.product_id = p.id and bp.batch_id = v_batch_id
    where p.active
    order by p.id
    for update of bp
  loop
    v_qty := coalesce((p_data->'items'->>v_product.id)::integer, 0);
    if v_qty < 0 then
      raise exception using errcode = 'P0001', message = 'choose a real number of bottles.';
    end if;
    if v_qty > v_product.capacity - v_product.reserved then
      raise exception using errcode = 'P0001', message = 'the requested stock is no longer available. lower the amount.';
    end if;
    v_count := v_count + v_qty;
    v_total := v_total + (v_qty * v_product.price_php);
  end loop;

  if v_count = 0 then
    raise exception using errcode = 'P0001', message = 'add at least one bottle.';
  end if;

  insert into public.brew_orders (
    client_token, ref, batch_id, customer_name, phone, delivery_method,
    address, landmark, delivery_note, latitude, longitude, payment_method,
    receipt_path, total_php
  ) values (
    (p_data->>'clientToken')::uuid,
    p_data->>'ref',
    v_batch_id,
    p_data->>'name',
    p_data->>'phone',
    p_data->>'method',
    coalesce(p_data->>'address', ''),
    coalesce(p_data->>'landmark', ''),
    coalesce(p_data->>'note', ''),
    nullif(p_data->>'lat', '')::numeric,
    nullif(p_data->>'lng', '')::numeric,
    p_data->>'payment',
    nullif(p_data->>'receiptPath', ''),
    v_total
  ) returning id into v_order_id;

  for v_product in
    select p.id, p.price_php
    from public.brew_products p
    where p.active
  loop
    v_qty := coalesce((p_data->'items'->>v_product.id)::integer, 0);
    if v_qty > 0 then
      update public.brew_batch_products
      set reserved = reserved + v_qty
      where batch_id = v_batch_id and product_id = v_product.id;
      insert into public.brew_order_items (order_id, product_id, quantity, unit_price_php)
      values (v_order_id, v_product.id, v_qty, v_product.price_php);
    end if;
  end loop;

  return public.brew_order_payload(v_order_id);
end;
$$;

create or replace function public.brew_cancel_order(p_ref text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.brew_orders%rowtype;
  v_close_at timestamptz;
  v_item record;
begin
  select * into v_order
  from public.brew_orders
  where ref = upper(trim(p_ref)) and phone = p_phone
  for update;

  if v_order.id is null then
    raise exception using errcode = 'P0001', message = 'no order matches that reference and phone number.';
  end if;
  if v_order.status <> 'reserved' then
    raise exception using errcode = 'P0001', message = 'this order is already cancelled.';
  end if;

  select close_at into v_close_at from public.brew_batches where id = v_order.batch_id;
  if now() >= least(v_order.created_at + interval '72 hours', v_close_at) then
    raise exception using errcode = 'P0001', message = 'cancellation has closed for this order. message us if you need help.';
  end if;

  update public.brew_orders
  set status = 'cancelled', cancelled_at = now(), cancelled_by = 'customer'
  where id = v_order.id;

  for v_item in select product_id, quantity from public.brew_order_items where order_id = v_order.id
  loop
    update public.brew_batch_products
    set reserved = greatest(0, reserved - v_item.quantity)
    where batch_id = v_order.batch_id and product_id = v_item.product_id;
  end loop;

  return public.brew_order_payload(v_order.id);
end;
$$;

create or replace function public.brew_lookup_order(p_ref text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
begin
  select id into v_order_id
  from public.brew_orders
  where ref = upper(trim(p_ref)) and phone = p_phone;
  if v_order_id is null then
    raise exception using errcode = 'P0001', message = 'no order matches that reference and phone number. check both and try again.';
  end if;
  return public.brew_order_payload(v_order_id);
end;
$$;

create or replace function public.brew_check_rate_limit(
  p_client_hash text,
  p_action text,
  p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := date_trunc('hour', now());
  v_count integer;
begin
  if p_action not in ('create', 'lookup', 'cancel') or p_limit < 1 then
    return false;
  end if;

  insert into public.brew_request_limits (client_hash, action, window_start, request_count)
  values (p_client_hash, p_action, v_window, 1)
  on conflict (client_hash, action, window_start)
  do update set request_count = public.brew_request_limits.request_count + 1
  returning request_count into v_count;

  delete from public.brew_request_limits where window_start < now() - interval '2 days';
  return v_count <= p_limit;
end;
$$;

revoke all on public.brew_products, public.brew_batches, public.brew_batch_products,
  public.brew_orders, public.brew_order_items, public.brew_request_limits from anon, authenticated;
revoke all on function public.brew_ensure_current_batch() from public, anon, authenticated;
revoke all on function public.brew_order_payload(uuid) from public, anon, authenticated;
revoke all on function public.brew_catalog() from public, anon, authenticated;
revoke all on function public.brew_reserve_order(jsonb) from public, anon, authenticated;
revoke all on function public.brew_cancel_order(text, text) from public, anon, authenticated;
revoke all on function public.brew_lookup_order(text, text) from public, anon, authenticated;
revoke all on function public.brew_check_rate_limit(text, text, integer) from public, anon, authenticated;
grant execute on function public.brew_ensure_current_batch() to service_role;
grant execute on function public.brew_order_payload(uuid) to service_role;
grant execute on function public.brew_catalog() to service_role;
grant execute on function public.brew_reserve_order(jsonb) to service_role;
grant execute on function public.brew_cancel_order(text, text) to service_role;
grant execute on function public.brew_lookup_order(text, text) to service_role;
grant execute on function public.brew_check_rate_limit(text, text, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brew-receipts', 'brew-receipts', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728;
