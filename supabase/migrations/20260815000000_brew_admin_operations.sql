-- Admin operations for the live store: order review, payment review, stock control.
-- Every function stays service_role only. The Pages Function is the single caller,
-- and it checks the Supabase admin session before it calls any of them.

-- The most recent orders, newest first, with the full delivery and payment detail.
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

-- One round trip for the admin drawer: orders, batch totals, and stock per product.
create or replace function public.brew_admin_overview(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_code text;
begin
  v_batch_id := public.brew_ensure_current_batch();
  select code into v_code from public.brew_batches where id = v_batch_id;

  return jsonb_build_object(
    'batchCode', v_code,
    'orders', public.brew_admin_orders(p_limit),
    'capacity', coalesce((
      select jsonb_object_agg(bp.product_id, jsonb_build_object(
        'capacity', bp.capacity,
        'reserved', bp.reserved,
        'left', bp.capacity - bp.reserved
      ))
      from public.brew_batch_products bp
      where bp.batch_id = v_batch_id
    ), '{}'::jsonb),
    'summary', jsonb_build_object(
      'orders', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved'
      ),
      'cancelled', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'cancelled'
      ),
      'bottles', coalesce((
        select sum(oi.quantity)
        from public.brew_order_items oi
        join public.brew_orders o on o.id = oi.order_id
        where o.batch_id = v_batch_id and o.status = 'reserved'
      ), 0),
      'revenue', coalesce((
        select sum(o.total_php) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved'
      ), 0),
      'maxim', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved' and o.delivery_method = 'maxim'
      ),
      'pickup', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved' and o.delivery_method = 'pickup'
      ),
      'receiptPending', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved' and o.payment_status = 'receipt_pending'
      ),
      'verified', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved' and o.payment_status = 'verified'
      ),
      'rejected', (
        select count(*) from public.brew_orders o
        where o.batch_id = v_batch_id and o.status = 'reserved' and o.payment_status = 'rejected'
      )
    )
  );
end;
$$;

-- Stock control. It sets this batch and the weekly default in one step.
-- It can never drop below the bottles that customers already hold.
create or replace function public.brew_admin_set_capacity(p_capacity jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_row record;
  v_raw numeric;
  v_next integer;
begin
  if p_capacity is null or jsonb_typeof(p_capacity) <> 'object' then
    raise exception using errcode = 'P0001', message = 'enter each stock count as a whole number from 0 to 999.';
  end if;

  v_batch_id := public.brew_ensure_current_batch();

  for v_row in
    select bp.product_id, bp.reserved
    from public.brew_batch_products bp
    where bp.batch_id = v_batch_id
    order by bp.product_id
    for update
  loop
    if p_capacity ? v_row.product_id then
      if jsonb_typeof(p_capacity->v_row.product_id) <> 'number' then
        raise exception using errcode = 'P0001', message = 'enter each stock count as a whole number from 0 to 999.';
      end if;
      -- a fraction must fail here. it must never round into a stock count.
      v_raw := (p_capacity->>v_row.product_id)::numeric;
      if v_raw is null or v_raw <> trunc(v_raw) or v_raw < 0 or v_raw > 999 then
        raise exception using errcode = 'P0001', message = 'enter each stock count as a whole number from 0 to 999.';
      end if;
      v_next := v_raw::integer;
      if v_next < v_row.reserved then
        raise exception using errcode = 'P0001', message = 'stock cannot go below the bottles already reserved.';
      end if;

      update public.brew_batch_products
      set capacity = v_next
      where batch_id = v_batch_id and product_id = v_row.product_id;

      update public.brew_products
      set weekly_capacity = v_next, updated_at = now()
      where id = v_row.product_id;
    end if;
  end loop;

  return public.brew_catalog();
end;
$$;

-- Payment review. It records the decision only. It never moves stock.
create or replace function public.brew_admin_set_payment_status(p_ref text, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
begin
  if p_status not in ('receipt_pending', 'verified', 'rejected') then
    raise exception using errcode = 'P0001', message = 'choose a valid payment status.';
  end if;

  update public.brew_orders
  set payment_status = p_status
  where ref = upper(trim(p_ref))
  returning id into v_order_id;

  if v_order_id is null then
    raise exception using errcode = 'P0001', message = 'no order matches that reference.';
  end if;

  return public.brew_order_payload(v_order_id);
end;
$$;

-- Admin cancellation. It returns the bottles to the batch, with no customer
-- deadline and no phone number. A rejected payment needs this release path.
create or replace function public.brew_admin_cancel_order(p_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.brew_orders%rowtype;
  v_item record;
begin
  select * into v_order
  from public.brew_orders
  where ref = upper(trim(p_ref))
  for update;

  if v_order.id is null then
    raise exception using errcode = 'P0001', message = 'no order matches that reference.';
  end if;
  if v_order.status <> 'reserved' then
    raise exception using errcode = 'P0001', message = 'this order is already cancelled.';
  end if;

  update public.brew_orders
  set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin'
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

-- The storage path of one receipt. The Pages Function streams the private file.
create or replace function public.brew_admin_receipt_path(p_ref text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select receipt_path from public.brew_orders where ref = upper(trim(p_ref));
$$;

revoke all on function public.brew_admin_orders(integer) from public, anon, authenticated;
revoke all on function public.brew_admin_overview(integer) from public, anon, authenticated;
revoke all on function public.brew_admin_set_capacity(jsonb) from public, anon, authenticated;
revoke all on function public.brew_admin_set_payment_status(text, text) from public, anon, authenticated;
revoke all on function public.brew_admin_cancel_order(text) from public, anon, authenticated;
revoke all on function public.brew_admin_receipt_path(text) from public, anon, authenticated;

grant execute on function public.brew_admin_orders(integer) to service_role;
grant execute on function public.brew_admin_overview(integer) to service_role;
grant execute on function public.brew_admin_set_capacity(jsonb) to service_role;
grant execute on function public.brew_admin_set_payment_status(text, text) to service_role;
grant execute on function public.brew_admin_cancel_order(text) to service_role;
grant execute on function public.brew_admin_receipt_path(text) to service_role;
