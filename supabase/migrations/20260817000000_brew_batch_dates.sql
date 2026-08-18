-- Batch date control. The admin sets the release time and the pre-order close
-- time of the current batch. The batch keeps its id, its stock, and its orders.
-- The function stays service_role only, like every other admin function.

create or replace function public.brew_admin_set_batch_dates(
  p_ready_at timestamptz,
  p_close_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_id uuid;
  v_code text;
  v_next_code text;
begin
  if p_ready_at is null or p_close_at is null then
    raise exception using errcode = 'P0001', message = 'choose both a release time and a pre-order close time.';
  end if;
  if p_close_at >= p_ready_at then
    raise exception using errcode = 'P0001', message = 'the pre-order close time must come before the release time.';
  end if;
  -- a close time in the past would end this batch at once, and the next call to
  -- brew_ensure_current_batch would open a different batch with default stock.
  if p_close_at <= now() then
    raise exception using errcode = 'P0001', message = 'the pre-order close time must be in the future. to stop sales now, set the stock to the reserved count.';
  end if;
  if p_ready_at > now() + interval '365 days' then
    raise exception using errcode = 'P0001', message = 'choose a release time within one year.';
  end if;

  v_batch_id := public.brew_ensure_current_batch();
  select code into v_code from public.brew_batches where id = v_batch_id;

  -- the code is a date label, so it follows the release date
  v_next_code := 'batch-' || to_char(p_ready_at at time zone 'Asia/Manila', 'YYYYMMDD');
  if v_next_code <> v_code
     and exists (select 1 from public.brew_batches where code = v_next_code) then
    raise exception using errcode = 'P0001', message = 'another batch already uses that release date.';
  end if;

  update public.brew_batches
  set ready_at = p_ready_at,
      close_at = p_close_at,
      code = v_next_code,
      status = 'open'
  where id = v_batch_id;

  return public.brew_catalog();
end;
$$;

revoke all on function public.brew_admin_set_batch_dates(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.brew_admin_set_batch_dates(timestamptz, timestamptz) to service_role;
