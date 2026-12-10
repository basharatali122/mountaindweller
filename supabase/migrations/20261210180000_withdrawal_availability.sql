-- Withdrawal availability fix (2026-12-10).
-- Problem: create_withdrawal computed available = balance - held - immature,
-- which double-counts held amounts (balance already excludes holds) and
-- counts credits that were already spent on purchases, so members saw a
-- wallet balance but every submit failed with no clear unlock date.
-- Fix: FIFO maturity. Debits consume the oldest credits first; the
-- withdrawable amount is mature credits minus net debits, capped at the
-- wallet balance. A new read-only RPC exposes the same math plus the next
-- unlock date so the UI can explain the 7-day rule before submit.

create or replace function public.withdrawal_availability_internal(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hold_days int := public.get_setting_int('withdrawal_hold_days', 7);
  v_min bigint := public.get_setting_int('withdrawal_min_pkr', 1000)::bigint;
  v_balance bigint;
  v_held bigint;
  v_mature bigint;
  v_net_debits bigint;
  v_available bigint;
  v_next_unlock timestamptz;
begin
  select balance, held_amount into v_balance, v_held
  from public.wallets where user_id = p_user;
  if not found then
    return jsonb_build_object('success', false, 'error', 'wallet_not_found');
  end if;

  select coalesce(sum(amount), 0) into v_mature
  from public.transactions
  where user_id = p_user
    and amount > 0
    and type in ('deposit', 'referral_bonus', 'passive_bonus', 'safepay_credit', 'refund', 'adjustment')
    and created_at <= now() - make_interval(days => v_hold_days);

  select coalesce(sum(-amount) filter (where amount < 0), 0)
       - coalesce(sum(amount) filter (where type = 'withdrawal_release'), 0)
  into v_net_debits
  from public.transactions
  where user_id = p_user;

  v_available := least(v_balance, greatest(v_mature - v_net_debits, 0));

  if v_available < v_balance then
    select min(created_at) + make_interval(days => v_hold_days) into v_next_unlock
    from public.transactions
    where user_id = p_user
      and amount > 0
      and type in ('deposit', 'referral_bonus', 'passive_bonus', 'safepay_credit', 'refund', 'adjustment')
      and created_at > now() - make_interval(days => v_hold_days);
  end if;

  return jsonb_build_object(
    'success', true,
    'balance', v_balance,
    'held', v_held,
    'available', v_available,
    'immature', greatest(v_balance - v_available, 0),
    'minimum', v_min,
    'hold_days', v_hold_days,
    'next_unlock_at', v_next_unlock
  );
end;
$$;

create or replace function public.get_withdrawal_availability()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  return public.withdrawal_availability_internal(auth.uid());
end;
$$;

create or replace function public.create_withdrawal(
  p_amount bigint, p_bank_name text, p_account_title text, p_account_number text,
  p_cnic text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_min bigint;
  v_balance bigint;
  v_avail jsonb;
  v_available bigint;
  v_withdrawal_id uuid;
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if not public.require_active_member(v_user) then
    return jsonb_build_object('success', false, 'error', 'account_suspended');
  end if;

  v_min := public.get_setting_int('withdrawal_min_pkr', 1000)::bigint;

  if p_amount is null or p_amount < v_min then
    return jsonb_build_object('success', false, 'error', 'below_minimum', 'minimum', v_min);
  end if;
  if coalesce(trim(p_bank_name), '') = '' or coalesce(trim(p_account_title), '') = ''
     or coalesce(trim(p_account_number), '') = '' then
    return jsonb_build_object('success', false, 'error', 'bank_details_required');
  end if;
  if p_cnic is not null and p_cnic !~ '^[0-9]{13}$' then
    return jsonb_build_object('success', false, 'error', 'invalid_cnic');
  end if;

  -- Save payout details (CNIC required before the first withdrawal).
  insert into public.member_payout_details (user_id, cnic, bank_name, account_title, account_number)
  values (v_user, p_cnic, trim(p_bank_name), trim(p_account_title), trim(p_account_number))
  on conflict (user_id) do update
    set cnic = coalesce(excluded.cnic, public.member_payout_details.cnic),
        bank_name = excluded.bank_name,
        account_title = excluded.account_title,
        account_number = excluded.account_number;

  if not exists (
    select 1 from public.member_payout_details
    where user_id = v_user and cnic is not null
  ) then
    return jsonb_build_object('success', false, 'error', 'cnic_required');
  end if;

  -- Lock the wallet, then apply FIFO maturity (see availability helper).
  select balance into v_balance
  from public.wallets where user_id = v_user for update;

  v_avail := public.withdrawal_availability_internal(v_user);
  v_available := coalesce((v_avail ->> 'available')::bigint, 0);

  if p_amount > v_available then
    return jsonb_build_object('success', false, 'error', 'insufficient_available_balance',
      'available', v_available,
      'next_unlock_at', v_avail -> 'next_unlock_at',
      'hold_days', v_avail -> 'hold_days');
  end if;

  -- Move the amount from balance into held until the admin pays or rejects.
  update public.wallets
  set balance = balance - p_amount, held_amount = held_amount + p_amount
  where user_id = v_user
  returning balance into v_balance;

  insert into public.transactions (user_id, type, amount, balance_after, description)
  values (v_user, 'withdrawal_hold', -p_amount, v_balance, 'Withdrawal hold');

  insert into public.withdrawals (user_id, amount, bank_name, account_title, account_number)
  values (v_user, p_amount, trim(p_bank_name), trim(p_account_title), trim(p_account_number))
  returning id into v_withdrawal_id;

  update public.transactions set reference_type = 'withdrawal', reference_id = v_withdrawal_id
  where id = (select id from public.transactions
              where user_id = v_user and type = 'withdrawal_hold' and reference_id is null
              order by created_at desc limit 1);

  return jsonb_build_object('success', true, 'withdrawal_id', v_withdrawal_id, 'amount', p_amount);
end;
$$;

grant execute on function public.get_withdrawal_availability() to authenticated;
grant execute on function public.create_withdrawal(bigint, text, text, text, text) to authenticated;
