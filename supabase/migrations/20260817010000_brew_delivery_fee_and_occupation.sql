-- Two order changes.
-- 1. Maxim delivery adds a flat fee to the order total. The database is the only
--    authority on the total, so the fee lives here.
-- 2. The customer can give an optional industry or occupation.
-- To change the fee later, edit v_delivery_fee in brew_reserve_order below.

alter table public.brew_orders
  add column if not exists occupation text not null default '';

alter table public.brew_orders
  add column if not exists delivery_fee_php integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'brew_orders_delivery_fee_php_check'
  ) then
    alter table public.brew_orders
      add constraint brew_orders_delivery_fee_php_check check (delivery_fee_php >= 0);
  end if;
end;
$$;

-- The order payload gains the fee and the occupation.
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
    'occupation', o.occupation,
    'phone', o.phone,
    'items', coalesce((
      select jsonb_object_agg(oi.product_id, oi.quantity)
      from public.brew_order_items oi
      where oi.order_id = o.id
    ), '{}'::jsonb),
    'total', o.total_php,
    'deliveryFee', o.delivery_fee_php,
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

-- The reservation stores the occupation and adds the delivery fee to the total.
create or replace function public.brew_reserve_order(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delivery_fee constant integer := 30;
  v_batch_id uuid;
  v_order_id uuid;
  v_existing_id uuid;
  v_product record;
  v_qty integer;
  v_count integer := 0;
  v_total integer := 0;
  v_method text;
  v_fee integer := 0;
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
    raise exception using errcode = 'P0001', message = 'this batch has closed. the next batch opens soon.';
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

  v_method := p_data->>'method';
  if v_method = 'maxim' then
    v_fee := v_delivery_fee;
  end if;
  v_total := v_total + v_fee;

  insert into public.brew_orders (
    client_token, ref, batch_id, customer_name, occupation, phone, delivery_method,
    address, landmark, delivery_note, latitude, longitude, payment_method,
    receipt_path, total_php, delivery_fee_php
  ) values (
    (p_data->>'clientToken')::uuid,
    p_data->>'ref',
    v_batch_id,
    p_data->>'name',
    left(coalesce(p_data->>'occupation', ''), 80),
    p_data->>'phone',
    v_method,
    coalesce(p_data->>'address', ''),
    coalesce(p_data->>'landmark', ''),
    coalesce(p_data->>'note', ''),
    nullif(p_data->>'lat', '')::numeric,
    nullif(p_data->>'lng', '')::numeric,
    p_data->>'payment',
    nullif(p_data->>'receiptPath', ''),
    v_total,
    v_fee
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

-- The admin order list gains the fee and the occupation.
create or replace function public.brew_admin_orders(p_limit integer default 100)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(payload order by created_at desc), '[]'::jsonb)
  from (
    select
      o.created_at,
      jsonb_build_object(
        'ref', o.ref,
        'batch', b.code,
        'name', o.customer_name,
        'occupation', o.occupation,
        'phone', o.phone,
        'items', coalesce((
          select jsonb_object_agg(oi.product_id, oi.quantity)
          from public.brew_order_items oi
          where oi.order_id = o.id
        ), '{}'::jsonb),
        'total', o.total_php,
        'deliveryFee', o.delivery_fee_php,
        'method', o.delivery_method,
        'address', o.address,
        'landmark', o.landmark,
        'note', o.delivery_note,
        'lat', o.latitude,
        'lng', o.longitude,
        'payment', o.payment_method,
        'paymentStatus', o.payment_status,
        'status', o.status,
        'hasReceipt', o.receipt_path is not null,
        'createdAt', extract(epoch from o.created_at) * 1000,
        'cancelledAt', case when o.cancelled_at is null then null else extract(epoch from o.cancelled_at) * 1000 end,
        'cancelledBy', o.cancelled_by
      ) as payload
    from public.brew_orders o
    join public.brew_batches b on b.id = o.batch_id
    order by o.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 500))
  ) recent;
$$;

revoke all on function public.brew_order_payload(uuid) from public, anon, authenticated;
revoke all on function public.brew_reserve_order(jsonb) from public, anon, authenticated;
revoke all on function public.brew_admin_orders(integer) from public, anon, authenticated;

grant execute on function public.brew_order_payload(uuid) to service_role;
grant execute on function public.brew_reserve_order(jsonb) to service_role;
grant execute on function public.brew_admin_orders(integer) to service_role;
