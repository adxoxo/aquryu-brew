-- The customer pays the rider on arrival, so the store never charges for delivery.
-- Adam messages the delivery cost 1 to 2 days after the pre-order.
-- The delivery_fee_php column stays. It keeps the value of any older order and it
-- gives one place to restore a charged fee later.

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
  v_method text;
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
    0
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

revoke all on function public.brew_reserve_order(jsonb) from public, anon, authenticated;
grant execute on function public.brew_reserve_order(jsonb) to service_role;
