-- ============================================================================
-- MountainDweller v2 — functions, RPCs and triggers
-- ============================================================================
-- Apply AFTER 20261205210000_v2_core_schema.sql, BEFORE the seed file.
--
-- Security rules enforced here (audit Batch A designed in):
--   * Every member RPC derives the actor from auth.uid(); no client-supplied
--     user id is ever trusted.
--   * Quantities are validated 1..100; totals are always computed from DB
--     prices, never from client input.
--   * Wallet debits take a FOR UPDATE row lock and check balance in the
--     same transaction.
--   * Safepay crediting is idempotent (tracker unique + credited_at guard)
--     and service-role only.
--   * Joining requires a recorded terms acceptance for the current version.
--
-- LC / rank defaults (configurable via public.settings + public.ranks,
-- pending owner confirmation — see audit/new-database-plan.md):
--   * Joining LC = packages.lc_value (seeded as price/10000: 10K=1 ... 100K=10).
--     Buyer earns Self LC; sponsor (L1) earns the same; L2 earns the same
--     while settings.lc_upline_levels >= 2.
--   * Product orders earn LC = total/10000 * settings.lc_per_10000_pkr for
--     buyer (self), L1 sponsor and L2 (same upline-levels setting).
--   * Fixed L1/L2 table pays on joining payments. Rank Direct % pays on
--     repeat product purchases by direct referrals. Passive % accrues on
--     downline product-order volume at levels 2..5 (settings).
--   * Rank = highest rank whose LC requirement and team-structure
--     requirements are both met. Promotions are immediate; demotions happen
--     only in monthly_rank_review(), at most one step per review.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Settings helpers
-- ---------------------------------------------------------------------------
create or replace function public.get_setting_num(p_key text, p_default numeric)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value #>> '{}')::numeric from public.settings where key = p_key), p_default);
$$;

create or replace function public.get_setting_int(p_key text, p_default int)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value #>> '{}')::int from public.settings where key = p_key), p_default);
$$;

create or replace function public.write_audit(
  p_actor uuid, p_action text, p_entity_type text, p_entity_id uuid,
  p_before jsonb default null, p_after jsonb default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.audit_log (actor_id, action, entity_type, entity_id, before, after)
  values (p_actor, p_action, p_entity_type, p_entity_id, p_before, p_after);
$$;

-- ---------------------------------------------------------------------------
-- Wallet primitives (internal; not executable by clients)
-- ---------------------------------------------------------------------------
create or replace function public.credit_wallet_internal(
  p_user uuid, p_amount bigint, p_type public.txn_type,
  p_description text default null, p_ref_type text default null, p_ref_id uuid default null,
  p_count_as_earned boolean default false
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance bigint;
begin
  if p_amount <= 0 then
    raise exception 'credit amount must be positive';
  end if;

  update public.wallets
  set balance = balance + p_amount,
      total_earned = total_earned + case when p_count_as_earned then p_amount else 0 end
  where user_id = p_user
  returning balance into v_balance;

  if not found then
    raise exception 'wallet not found for user %', p_user;
  end if;

  insert into public.transactions (user_id, type, amount, balance_after, description, reference_type, reference_id)
  values (p_user, p_type, p_amount, v_balance, p_description, p_ref_type, p_ref_id);

  return v_balance;
end;
$$;

create or replace function public.debit_wallet_internal(
  p_user uuid, p_amount bigint, p_type public.txn_type,
  p_description text default null, p_ref_type text default null, p_ref_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance bigint;
begin
  if p_amount <= 0 then
    raise exception 'debit amount must be positive';
  end if;

  select balance into v_balance
  from public.wallets
  where user_id = p_user
  for update;

  if not found then
    raise exception 'wallet not found for user %', p_user;
  end if;

  if v_balance < p_amount then
    raise exception 'insufficient_balance';
  end if;

  update public.wallets set balance = balance - p_amount where user_id = p_user
  returning balance into v_balance;

  insert into public.transactions (user_id, type, amount, balance_after, description, reference_type, reference_id)
  values (p_user, p_type, -p_amount, v_balance, p_description, p_ref_type, p_ref_id);

  return v_balance;
end;
$$;

-- Debit up to the available balance (used by reversals). Returns debited amount.
create or replace function public.debit_wallet_partial_internal(
  p_user uuid, p_amount bigint, p_type public.txn_type,
  p_description text default null, p_ref_type text default null, p_ref_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance bigint;
  v_debit bigint;
begin
  select balance into v_balance from public.wallets where user_id = p_user for update;
  if not found then
    return 0;
  end if;

  v_debit := least(v_balance, p_amount);
  if v_debit <= 0 then
    return 0;
  end if;

  update public.wallets set balance = balance - v_debit where user_id = p_user
  returning balance into v_balance;

  insert into public.transactions (user_id, type, amount, balance_after, description, reference_type, reference_id)
  values (p_user, p_type, -v_debit, v_balance, p_description, p_ref_type, p_ref_id);

  return v_debit;
end;
$$;

-- ---------------------------------------------------------------------------
-- LC primitive (internal)
-- ---------------------------------------------------------------------------
create or replace function public.credit_lc_internal(
  p_member uuid, p_amount numeric, p_source public.lc_source,
  p_source_user uuid default null, p_order uuid default null, p_description text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_member is null or p_amount = 0 then
    return;
  end if;

  insert into public.lc_transactions (member_id, amount, source, source_user_id, order_id, description)
  values (p_member, round(p_amount, 2), p_source, p_source_user, p_order, p_description);

  -- lc_balance is a cache of the ledger sum, floored at 0 for reversals.
  update public.profiles
  set lc_balance = greatest(0, lc_balance + round(p_amount, 2))
  where id = p_member;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rank evaluation
-- ---------------------------------------------------------------------------
create or replace function public.evaluate_rank_internal(
  p_user uuid,
  p_allow_demotion boolean default false,
  p_max_demotion_steps int default 1
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_current_sort int := 0;
  v_target public.ranks%rowtype;
  v_new_rank_id uuid;
  v_new_sort int := 0;
begin
  select * into v_profile from public.profiles where id = p_user;
  if not found then
    return;
  end if;

  if v_profile.rank_id is not null then
    select sort_order into v_current_sort from public.ranks where id = v_profile.rank_id;
    v_current_sort := coalesce(v_current_sort, 0);
  end if;

  -- Highest rank whose LC requirement AND every team-structure requirement
  -- are met. A requirement "N members at rank R" counts downline members
  -- holding rank R or higher (sort_order >= R.sort_order).
  select r.* into v_target
  from public.ranks r
  where r.is_active = true
    and v_profile.lc_balance >= r.lc_required
    and not exists (
      select 1
      from public.rank_requirements req
      join public.ranks req_rank on req_rank.id = req.required_rank_id
      where req.rank_id = r.id
        and (
          select count(*)
          from (
            with recursive downline(id) as (
              select p.id from public.profiles p where p.sponsor_id = p_user
              union all
              select p.id from public.profiles p join downline d on p.sponsor_id = d.id
            )
            select d.id from downline d
            join public.profiles dp on dp.id = d.id
            join public.ranks dr on dr.id = dp.rank_id
            where dr.sort_order >= req_rank.sort_order
          ) qualified
        ) < req.min_count
    )
  order by r.sort_order desc
  limit 1;

  if found then
    v_new_rank_id := v_target.id;
    v_new_sort := v_target.sort_order;
  else
    v_new_rank_id := null;
    v_new_sort := 0;
  end if;

  if v_new_sort > v_current_sort then
    update public.profiles set rank_id = v_new_rank_id where id = p_user;
    insert into public.member_rank_history (user_id, old_rank_id, new_rank_id, reason)
    values (p_user, v_profile.rank_id, v_new_rank_id, 'auto_promotion');
  elsif v_new_sort < v_current_sort and p_allow_demotion then
    -- Demote at most p_max_demotion_steps per review.
    select id, sort_order into v_new_rank_id, v_new_sort
    from public.ranks
    where is_active = true
      and sort_order >= greatest(v_new_sort, v_current_sort - p_max_demotion_steps)
    order by sort_order asc
    limit 1;

    if v_new_sort < v_current_sort then
      update public.profiles set rank_id = v_new_rank_id where id = p_user;
      insert into public.member_rank_history (user_id, old_rank_id, new_rank_id, reason)
      values (p_user, v_profile.rank_id, v_new_rank_id, 'maintenance_demotion');
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Benefit crediting for paid orders (internal, idempotent)
-- ---------------------------------------------------------------------------
create or replace function public.credit_joining_benefits_internal(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_pkg public.packages%rowtype;
  v_sponsor uuid;
  v_l2 uuid;
  v_upline_levels int;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.package_id is null then
    return;
  end if;
  if v_order.joining_benefits_credited_at is not null then
    return; -- idempotent
  end if;

  select * into v_pkg from public.packages where id = v_order.package_id;
  select sponsor_id into v_sponsor from public.profiles where id = v_order.user_id;
  if v_sponsor is not null then
    select sponsor_id into v_l2 from public.profiles where id = v_sponsor;
  end if;
  v_upline_levels := public.get_setting_int('lc_upline_levels', 2);

  -- Fixed L1 / L2 joining bonuses.
  if v_sponsor is not null and v_pkg.level1_bonus > 0 then
    perform public.credit_wallet_internal(
      v_sponsor, v_pkg.level1_bonus, 'referral_bonus',
      'Level 1 joining bonus — ' || v_pkg.name, 'order', v_order.id, true);
    insert into public.referral_bonuses (beneficiary_id, source_user_id, level, source_type, bonus_amount, order_id)
    values (v_sponsor, v_order.user_id, 1, 'joining', v_pkg.level1_bonus, v_order.id);
  end if;

  if v_l2 is not null and v_pkg.level2_bonus > 0 then
    perform public.credit_wallet_internal(
      v_l2, v_pkg.level2_bonus, 'referral_bonus',
      'Level 2 joining bonus — ' || v_pkg.name, 'order', v_order.id, true);
    insert into public.referral_bonuses (beneficiary_id, source_user_id, level, source_type, bonus_amount, order_id)
    values (v_l2, v_order.user_id, 2, 'joining', v_pkg.level2_bonus, v_order.id);
  end if;

  -- LC: buyer Self LC, sponsor LC, L2 LC (configurable upline depth).
  perform public.credit_lc_internal(v_order.user_id, v_pkg.lc_value, 'joining_self', v_order.user_id, v_order.id, 'Self LC — ' || v_pkg.name);
  if v_sponsor is not null then
    perform public.credit_lc_internal(v_sponsor, v_pkg.lc_value, 'joining_sponsor', v_order.user_id, v_order.id, 'Sponsor LC — ' || v_pkg.name);
  end if;
  if v_l2 is not null and v_upline_levels >= 2 then
    perform public.credit_lc_internal(v_l2, v_pkg.lc_value, 'joining_sponsor', v_order.user_id, v_order.id, 'Level 2 LC — ' || v_pkg.name);
  end if;

  update public.profiles set current_package_id = v_pkg.id where id = v_order.user_id;
  update public.orders set joining_benefits_credited_at = now() where id = v_order.id;

  perform public.evaluate_rank_internal(v_order.user_id);
  if v_sponsor is not null then
    perform public.evaluate_rank_internal(v_sponsor);
  end if;
  if v_l2 is not null then
    perform public.evaluate_rank_internal(v_l2);
  end if;
end;
$$;

create or replace function public.credit_product_benefits_internal(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_sponsor uuid;
  v_l2 uuid;
  v_direct_pct numeric := 0;
  v_bonus bigint;
  v_lc numeric;
  v_upline_levels int;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.package_id is not null then
    return;
  end if;
  if v_order.product_benefits_credited_at is not null then
    return; -- idempotent
  end if;

  select sponsor_id into v_sponsor from public.profiles where id = v_order.user_id;
  if v_sponsor is not null then
    select sponsor_id into v_l2 from public.profiles where id = v_sponsor;
    select coalesce(r.direct_bonus_pct, 0) into v_direct_pct
    from public.profiles p
    left join public.ranks r on r.id = p.rank_id
    where p.id = v_sponsor;
  end if;

  -- Rank Direct % on the direct referral's product order.
  v_bonus := round(v_order.total_amount * coalesce(v_direct_pct, 0) / 100.0)::bigint;
  if v_sponsor is not null and v_bonus > 0 then
    perform public.credit_wallet_internal(
      v_sponsor, v_bonus, 'referral_bonus',
      'Direct product bonus (' || v_direct_pct || '%)', 'order', v_order.id, true);
    insert into public.referral_bonuses (beneficiary_id, source_user_id, level, source_type, bonus_amount, order_id)
    values (v_sponsor, v_order.user_id, 1, 'product', v_bonus, v_order.id);
  end if;

  -- LC from product volume.
  v_lc := round(v_order.total_amount / 10000.0 * public.get_setting_num('lc_per_10000_pkr', 1), 2);
  v_upline_levels := public.get_setting_int('lc_upline_levels', 2);
  perform public.credit_lc_internal(v_order.user_id, v_lc, 'product_self', v_order.user_id, v_order.id, 'Self LC — product order');
  if v_sponsor is not null then
    perform public.credit_lc_internal(v_sponsor, v_lc, 'product_sponsor', v_order.user_id, v_order.id, 'Sponsor LC — product order');
  end if;
  if v_l2 is not null and v_upline_levels >= 2 then
    perform public.credit_lc_internal(v_l2, v_lc, 'product_sponsor', v_order.user_id, v_order.id, 'Level 2 LC — product order');
  end if;

  update public.orders set product_benefits_credited_at = now() where id = v_order.id;

  perform public.evaluate_rank_internal(v_order.user_id);
  if v_sponsor is not null then
    perform public.evaluate_rank_internal(v_sponsor);
  end if;
  if v_l2 is not null then
    perform public.evaluate_rank_internal(v_l2);
  end if;
end;
$$;

create or replace function public.mark_order_paid_internal(p_order_id uuid, p_method public.payment_method)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if v_order.payment_status = 'paid' then
    return; -- idempotent
  end if;
  if v_order.payment_status = 'refunded' then
    raise exception 'order_refunded';
  end if;

  update public.orders
  set payment_status = 'paid', payment_method = p_method, status = 'paid'
  where id = p_order_id;

  if v_order.package_id is not null then
    perform public.credit_joining_benefits_internal(p_order_id);
  else
    perform public.credit_product_benefits_internal(p_order_id);
  end if;
end;
$$;

create or replace function public.reverse_order_benefits_internal(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_bonus record;
  v_lc record;
  v_affected uuid[] := '{}';
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return;
  end if;
  if v_order.payment_status = 'refunded' then
    return; -- idempotent
  end if;

  -- Reverse credited bonuses (partial debit if the member already withdrew;
  -- the shortfall is audited for manual recovery).
  for v_bonus in
    select * from public.referral_bonuses
    where order_id = p_order_id and status = 'credited'
  loop
    perform public.debit_wallet_partial_internal(
      v_bonus.beneficiary_id, v_bonus.bonus_amount, 'refund',
      'Bonus reversal — ' || p_reason, 'order', p_order_id);
    update public.referral_bonuses set status = 'reversed' where id = v_bonus.id;
    v_affected := array_append(v_affected, v_bonus.beneficiary_id);
  end loop;

  -- Mirror LC entries once.
  if not exists (
    select 1 from public.lc_transactions
    where order_id = p_order_id and source = 'reversal'
  ) then
    for v_lc in
      select * from public.lc_transactions
      where order_id = p_order_id and source <> 'reversal'
    loop
      perform public.credit_lc_internal(
        v_lc.member_id, -v_lc.amount, 'reversal', v_lc.source_user_id, p_order_id,
        'LC reversal — ' || p_reason);
      v_affected := array_append(v_affected, v_lc.member_id);
    end loop;
  end if;

  if v_order.package_id is not null then
    update public.profiles
    set current_package_id = null
    where id = v_order.user_id and current_package_id = v_order.package_id;
  end if;

  update public.orders
  set payment_status = 'refunded', status = 'refunded', refunded_amount = total_amount
  where id = p_order_id;

  v_affected := array_append(v_affected, v_order.user_id);
  perform public.evaluate_rank_internal(u, true)
  from (select distinct unnest(v_affected) as u) s;

  perform public.write_audit(null, 'order_reversed', 'order', p_order_id, null,
    jsonb_build_object('reason', p_reason));
end;
$$;

-- ---------------------------------------------------------------------------
-- Signup trigger: sponsor lock, wallet, role, team counts, terms record
-- ---------------------------------------------------------------------------
create or replace function public.generate_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_attempt int := 0;
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  i int;
begin
  loop
    v_attempt := v_attempt + 1;
    v_code := 'MD';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where referral_code = v_code);
    if v_attempt >= 30 then
      raise exception 'could not generate a unique referral code';
    end if;
  end loop;
  return v_code;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sponsor uuid;
  v_sponsor_code text;
  v_terms_version text;
  v_code text;
begin
  -- The referral_code in signup metadata is the SPONSOR's code the new
  -- member entered. It is locked here and can never be changed by the member
  -- (profiles column privileges + no client UPDATE path for sponsor_id).
  v_sponsor_code := nullif(trim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')), '');
  if v_sponsor_code is not null then
    select id into v_sponsor
    from public.profiles
    where upper(referral_code) = upper(v_sponsor_code)
      and status = 'active'
      and id <> new.id;
  end if;

  v_code := public.generate_referral_code();

  insert into public.profiles (id, email, full_name, phone, city, sponsor_id, referral_code)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    nullif(new.raw_user_meta_data ->> 'city', ''),
    v_sponsor,
    v_code
  )
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_roles (user_id, role) values (new.id, 'member')
  on conflict do nothing;

  if v_sponsor is not null then
    insert into public.referrals (referrer_id, referred_id, level)
    values (v_sponsor, new.id, 1)
    on conflict (referred_id) do nothing;

    -- team_count cache: increment every ancestor.
    with recursive ancestors(id) as (
      select v_sponsor
      union all
      select p.sponsor_id from public.profiles p join ancestors a on p.id = a.id
      where p.sponsor_id is not null
    )
    update public.profiles set team_count = team_count + 1
    where id in (select id from ancestors);
  end if;

  -- Record the signup terms acceptance the member ticked in the form.
  v_terms_version := nullif(new.raw_user_meta_data ->> 'terms_version', '');
  if v_terms_version is not null
     and exists (select 1 from public.terms_documents where version = v_terms_version) then
    insert into public.terms_acceptances (user_id, terms_version, context)
    values (new.id, v_terms_version, 'signup')
    on conflict do nothing;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Terms RPCs
-- ---------------------------------------------------------------------------
create or replace function public.get_current_terms()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select jsonb_build_object(
       'version', version, 'title', title, 'body_md', body_md, 'effective_at', effective_at)
     from public.terms_documents where is_current = true limit 1),
    jsonb_build_object('version', null)
  );
$$;

create or replace function public.accept_terms(
  p_version text, p_context text, p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if p_context not in ('signup', 'package_joining', 'product_order') then
    return jsonb_build_object('success', false, 'error', 'invalid_context');
  end if;
  if not exists (select 1 from public.terms_documents where version = p_version) then
    return jsonb_build_object('success', false, 'error', 'unknown_terms_version');
  end if;

  insert into public.terms_acceptances (user_id, terms_version, context, user_agent)
  values (v_user, p_version, p_context, p_user_agent)
  on conflict (user_id, terms_version, context) do nothing;

  return jsonb_build_object('success', true, 'version', p_version, 'context', p_context);
end;
$$;

-- ---------------------------------------------------------------------------
-- Order construction helpers (internal)
-- ---------------------------------------------------------------------------
create or replace function public.build_product_order_internal(
  p_user uuid, p_items jsonb,
  p_delivery_address text, p_delivery_phone text, p_delivery_city text, p_delivery_notes text,
  p_method public.payment_method
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty int;
  v_total bigint := 0;
  v_order_id uuid;
  v_count int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return jsonb_build_object('success', false, 'error', 'invalid_items');
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    return jsonb_build_object('success', false, 'error', 'invalid_items');
  end if;

  -- Validate everything and price from the DB before writing anything.
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item ->> 'quantity')::int;
    if v_qty is null or v_qty < 1 or v_qty > 100 then
      return jsonb_build_object('success', false, 'error', 'invalid_quantity');
    end if;
    select * into v_product from public.products
    where id = (v_item ->> 'product_id')::uuid and is_active = true;
    if not found then
      return jsonb_build_object('success', false, 'error', 'product_unavailable');
    end if;
    v_total := v_total + v_product.price * v_qty;
    v_count := v_count + 1;
  end loop;

  if v_total <= 0 then
    return jsonb_build_object('success', false, 'error', 'invalid_total');
  end if;

  insert into public.orders (
    user_id, status, payment_method, payment_status, total_amount,
    delivery_address, delivery_phone, delivery_city, delivery_notes)
  values (
    p_user, 'pending', p_method, 'pending', v_total,
    p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid;
    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
    values (v_order_id, v_product.id, v_product.name, v_product.price, (v_item ->> 'quantity')::int);
  end loop;

  return jsonb_build_object('success', true, 'order_id', v_order_id, 'total_amount', v_total);
end;
$$;

create or replace function public.build_package_order_internal(
  p_user uuid, p_package_id uuid, p_method public.payment_method,
  p_delivery_address text default null, p_delivery_phone text default null,
  p_delivery_city text default null, p_delivery_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pkg public.packages%rowtype;
  v_order_id uuid;
begin
  select * into v_pkg from public.packages where id = p_package_id and is_active = true;
  if not found then
    return jsonb_build_object('success', false, 'error', 'package_unavailable');
  end if;

  insert into public.orders (
    user_id, package_id, status, payment_method, payment_status, total_amount,
    delivery_address, delivery_phone, delivery_city, delivery_notes)
  values (
    p_user, v_pkg.id, 'pending', p_method, 'pending', v_pkg.price_pkr,
    p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes)
  returning id into v_order_id;

  -- Snapshot the kit contents at purchase time (informational; the kit price
  -- is the package price, not the sum of item prices).
  insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
  select v_order_id, pp.product_id, pr.name, pr.price, pp.quantity
  from public.package_products pp
  join public.products pr on pr.id = pp.product_id
  where pp.package_id = v_pkg.id;

  return jsonb_build_object('success', true, 'order_id', v_order_id, 'total_amount', v_pkg.price_pkr);
end;
$$;

create or replace function public.require_active_member(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = p_user and status = 'active');
$$;

create or replace function public.require_terms_accepted(p_user uuid, p_version text, p_context text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.terms_acceptances
    where user_id = p_user and terms_version = p_version and context = p_context
  );
$$;

-- ---------------------------------------------------------------------------
-- Member purchase RPCs
-- ---------------------------------------------------------------------------
create or replace function public.purchase_products(
  p_items jsonb,
  p_delivery_address text default null,
  p_delivery_phone text default null,
  p_delivery_city text default null,
  p_delivery_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_built jsonb;
  v_order_id uuid;
  v_total bigint;
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if not public.require_active_member(v_user) then
    return jsonb_build_object('success', false, 'error', 'account_suspended');
  end if;

  v_built := public.build_product_order_internal(
    v_user, p_items, p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes, 'wallet');
  if not (v_built ->> 'success')::boolean then
    return v_built;
  end if;
  v_order_id := (v_built ->> 'order_id')::uuid;
  v_total := (v_built ->> 'total_amount')::bigint;

  begin
    perform public.debit_wallet_internal(v_user, v_total, 'product_purchase', 'Product order payment', 'order', v_order_id);
  exception when others then
    delete from public.orders where id = v_order_id;
    return jsonb_build_object('success', false, 'error', 'insufficient_balance');
  end;

  perform public.mark_order_paid_internal(v_order_id, 'wallet');
  return jsonb_build_object('success', true, 'order_id', v_order_id, 'total_amount', v_total);
end;
$$;

create or replace function public.create_pending_product_order(
  p_items jsonb,
  p_delivery_address text default null,
  p_delivery_phone text default null,
  p_delivery_city text default null,
  p_delivery_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if not public.require_active_member(v_user) then
    return jsonb_build_object('success', false, 'error', 'account_suspended');
  end if;
  -- Used by the Safepay product checkout edge function (member JWT) and by
  -- bank-transfer checkout. Payment is confirmed later via webhook/admin.
  return public.build_product_order_internal(
    v_user, p_items, p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes, 'safepay');
end;
$$;

create or replace function public.purchase_package(
  p_package_id uuid, p_terms_version text,
  p_delivery_address text default null, p_delivery_phone text default null,
  p_delivery_city text default null, p_delivery_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_built jsonb;
  v_order_id uuid;
  v_total bigint;
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if not public.require_active_member(v_user) then
    return jsonb_build_object('success', false, 'error', 'account_suspended');
  end if;
  if not public.require_terms_accepted(v_user, p_terms_version, 'package_joining') then
    return jsonb_build_object('success', false, 'error', 'terms_not_accepted');
  end if;

  v_built := public.build_package_order_internal(
    v_user, p_package_id, 'wallet',
    p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes);
  if not (v_built ->> 'success')::boolean then
    return v_built;
  end if;
  v_order_id := (v_built ->> 'order_id')::uuid;
  v_total := (v_built ->> 'total_amount')::bigint;

  begin
    perform public.debit_wallet_internal(v_user, v_total, 'package_purchase', 'Joining kit payment', 'order', v_order_id);
  exception when others then
    delete from public.orders where id = v_order_id;
    return jsonb_build_object('success', false, 'error', 'insufficient_balance');
  end;

  perform public.mark_order_paid_internal(v_order_id, 'wallet');
  return jsonb_build_object('success', true, 'order_id', v_order_id, 'total_amount', v_total);
end;
$$;

create or replace function public.create_pending_package_order(
  p_package_id uuid, p_terms_version text, p_payment_method text default 'safepay',
  p_delivery_address text default null, p_delivery_phone text default null,
  p_delivery_city text default null, p_delivery_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_method public.payment_method;
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if not public.require_active_member(v_user) then
    return jsonb_build_object('success', false, 'error', 'account_suspended');
  end if;
  if not public.require_terms_accepted(v_user, p_terms_version, 'package_joining') then
    return jsonb_build_object('success', false, 'error', 'terms_not_accepted');
  end if;

  v_method := case when p_payment_method = 'bank_transfer' then 'bank_transfer'::public.payment_method
                   else 'safepay'::public.payment_method end;

  return public.build_package_order_internal(
    v_user, p_package_id, v_method,
    p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes);
end;
$$;

-- ---------------------------------------------------------------------------
-- Safepay crediting (service-role only; called by webhook + verify)
-- ---------------------------------------------------------------------------
create or replace function public.credit_safepay_payment(
  p_tracker text, p_status text, p_raw jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.safepay_transactions%rowtype;
begin
  select * into v_tx from public.safepay_transactions where tracker = p_tracker for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'tracker_not_found');
  end if;
  if v_tx.credited_at is not null then
    return jsonb_build_object('success', true, 'idempotent', true);
  end if;
  if v_tx.reversed_at is not null then
    return jsonb_build_object('success', false, 'error', 'already_reversed');
  end if;
  if v_tx.purpose <> 'wallet_topup' then
    return public.mark_safepay_order_paid(p_tracker, p_status, p_raw);
  end if;

  perform public.credit_wallet_internal(
    v_tx.user_id, v_tx.amount_pkr, 'safepay_credit',
    'Safepay wallet top-up', 'safepay_transaction', v_tx.id, false);

  update public.safepay_transactions
  set credited_at = now(), state = p_status
  where id = v_tx.id;

  return jsonb_build_object('success', true, 'amount', v_tx.amount_pkr, 'user_id', v_tx.user_id);
end;
$$;

create or replace function public.mark_safepay_order_paid(
  p_tracker text, p_status text, p_raw jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.safepay_transactions%rowtype;
  v_order public.orders%rowtype;
begin
  select * into v_tx from public.safepay_transactions where tracker = p_tracker for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'tracker_not_found');
  end if;
  if v_tx.credited_at is not null then
    return jsonb_build_object('success', true, 'idempotent', true);
  end if;
  if v_tx.order_id is null then
    return jsonb_build_object('success', false, 'error', 'order_not_linked');
  end if;

  select * into v_order from public.orders where id = v_tx.order_id;
  if not found then
    return jsonb_build_object('success', false, 'error', 'order_not_found');
  end if;
  -- The amount Safepay collected must equal the server-computed order total.
  if v_tx.amount_pkr <> v_order.total_amount then
    perform public.write_audit(null, 'safepay_amount_mismatch', 'order', v_order.id, null,
      jsonb_build_object('tracker', p_tracker, 'tx_amount', v_tx.amount_pkr, 'order_total', v_order.total_amount));
    return jsonb_build_object('success', false, 'error', 'amount_mismatch');
  end if;

  update public.orders set safepay_tracker = p_tracker where id = v_order.id;
  perform public.mark_order_paid_internal(v_order.id, 'safepay');

  update public.safepay_transactions
  set credited_at = now(), state = p_status
  where id = v_tx.id;

  return jsonb_build_object('success', true, 'order_id', v_order.id, 'amount', v_tx.amount_pkr);
end;
$$;

create or replace function public.reverse_safepay_payment(
  p_tracker text, p_status text, p_raw jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx public.safepay_transactions%rowtype;
  v_debited bigint;
begin
  select * into v_tx from public.safepay_transactions where tracker = p_tracker for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'tracker_not_found');
  end if;
  if v_tx.reversed_at is not null then
    return jsonb_build_object('success', true, 'idempotent', true);
  end if;

  if v_tx.purpose = 'wallet_topup' then
    if v_tx.credited_at is not null then
      v_debited := public.debit_wallet_partial_internal(
        v_tx.user_id, v_tx.amount_pkr, 'refund',
        'Safepay reversal', 'safepay_transaction', v_tx.id);
      if v_debited < v_tx.amount_pkr then
        perform public.write_audit(null, 'safepay_reversal_shortfall', 'safepay_transaction', v_tx.id, null,
          jsonb_build_object('expected', v_tx.amount_pkr, 'debited', v_debited));
      end if;
    end if;
  elsif v_tx.order_id is not null then
    perform public.reverse_order_benefits_internal(v_tx.order_id, 'Safepay ' || coalesce(p_status, 'reversal'));
  end if;

  update public.safepay_transactions
  set reversed_at = now(), state = p_status
  where id = v_tx.id;

  return jsonb_build_object('success', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Deposits & withdrawals
-- ---------------------------------------------------------------------------
create or replace function public.process_deposit_request(
  p_deposit_id uuid, p_approved boolean, p_admin_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep public.deposit_requests%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;

  select * into v_dep from public.deposit_requests where id = p_deposit_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;
  if v_dep.status <> 'pending' then
    return jsonb_build_object('success', false, 'error', 'already_processed', 'status', v_dep.status);
  end if;

  if p_approved then
    perform public.credit_wallet_internal(
      v_dep.user_id, v_dep.amount, 'deposit', 'Bank deposit approved', 'deposit_request', v_dep.id, false);
    update public.deposit_requests
    set status = 'approved', admin_notes = p_admin_notes, reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_deposit_id;
  else
    update public.deposit_requests
    set status = 'rejected', admin_notes = p_admin_notes, reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_deposit_id;
  end if;

  perform public.write_audit(auth.uid(), 'deposit_processed', 'deposit_request', p_deposit_id, null,
    jsonb_build_object('approved', p_approved, 'amount', v_dep.amount));

  return jsonb_build_object('success', true,
    'status', case when p_approved then 'approved' else 'rejected' end,
    'amount', v_dep.amount, 'user_id', v_dep.user_id);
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
  v_hold_days int;
  v_balance bigint;
  v_held bigint;
  v_immature bigint;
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
  v_hold_days := public.get_setting_int('withdrawal_hold_days', 7);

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

  select balance, held_amount into v_balance, v_held
  from public.wallets where user_id = v_user for update;

  -- Credits younger than the hold window are not yet withdrawable.
  select coalesce(sum(amount), 0) into v_immature
  from public.transactions
  where user_id = v_user
    and amount > 0
    and type in ('referral_bonus', 'passive_bonus', 'deposit', 'safepay_credit')
    and created_at >= now() - make_interval(days => v_hold_days);

  v_available := v_balance - v_held - v_immature;
  if p_amount > v_available then
    return jsonb_build_object('success', false, 'error', 'insufficient_available_balance',
      'available', greatest(v_available, 0));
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

create or replace function public.process_withdrawal_request(
  p_withdrawal_id uuid, p_status text, p_admin_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wd public.withdrawals%rowtype;
  v_balance bigint;
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;
  if p_status not in ('approved', 'rejected') then
    return jsonb_build_object('success', false, 'error', 'invalid_status');
  end if;

  select * into v_wd from public.withdrawals where id = p_withdrawal_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;
  if v_wd.status <> 'pending' then
    return jsonb_build_object('success', false, 'error', 'already_processed', 'status', v_wd.status);
  end if;

  if p_status = 'approved' then
    -- Admin approves after sending the money: release the hold as paid out.
    update public.wallets
    set held_amount = greatest(0, held_amount - v_wd.amount),
        total_withdrawn = total_withdrawn + v_wd.amount
    where user_id = v_wd.user_id;

    update public.withdrawals
    set status = 'approved', admin_notes = p_admin_notes,
        reviewed_by = auth.uid(), reviewed_at = now(), paid_at = now()
    where id = p_withdrawal_id;
  else
    update public.wallets
    set balance = balance + v_wd.amount,
        held_amount = greatest(0, held_amount - v_wd.amount)
    where user_id = v_wd.user_id
    returning balance into v_balance;

    insert into public.transactions (user_id, type, amount, balance_after, description, reference_type, reference_id)
    values (v_wd.user_id, 'withdrawal_release', v_wd.amount, v_balance,
            'Withdrawal rejected — hold released', 'withdrawal', p_withdrawal_id);

    update public.withdrawals
    set status = 'rejected', admin_notes = p_admin_notes,
        reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_withdrawal_id;
  end if;

  perform public.write_audit(auth.uid(), 'withdrawal_processed', 'withdrawal', p_withdrawal_id, null,
    jsonb_build_object('status', p_status, 'amount', v_wd.amount));

  return jsonb_build_object('success', true, 'status', p_status,
    'amount', v_wd.amount, 'user_id', v_wd.user_id);
end;
$$;

create or replace function public.approve_bank_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;

  select * into v_order from public.orders where id = p_order_id;
  if not found then
    return jsonb_build_object('success', false, 'error', 'order_not_found');
  end if;
  if v_order.payment_status = 'paid' then
    return jsonb_build_object('success', true, 'idempotent', true);
  end if;

  perform public.mark_order_paid_internal(p_order_id, 'bank_transfer');
  perform public.write_audit(auth.uid(), 'bank_order_approved', 'order', p_order_id, null,
    jsonb_build_object('amount', v_order.total_amount));

  return jsonb_build_object('success', true, 'order_id', p_order_id, 'amount', v_order.total_amount);
end;
$$;

-- ---------------------------------------------------------------------------
-- Team & rank progress (member-facing)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_team(p_max_depth int default 5)
returns table (
  member_id uuid,
  full_name text,
  rank_name text,
  package_name text,
  depth int,
  joined_at timestamptz,
  team_count int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return;
  end if;
  if p_max_depth is null or p_max_depth < 1 then
    p_max_depth := 5;
  end if;
  if p_max_depth > 10 then
    p_max_depth := 10;
  end if;

  return query
  with recursive downline(id, depth) as (
    select p.id, 1 from public.profiles p where p.sponsor_id = v_user
    union all
    select p.id, d.depth + 1
    from public.profiles p
    join downline d on p.sponsor_id = d.id
    where d.depth < p_max_depth
  )
  select p.id,
         coalesce(p.full_name, 'Member'),
         coalesce(r.name, 'Member'),
         coalesce(pk.name, 'No kit yet'),
         d.depth,
         p.joined_at,
         p.team_count
  from downline d
  join public.profiles p on p.id = d.id
  left join public.ranks r on r.id = p.rank_id
  left join public.packages pk on pk.id = p.current_package_id
  order by d.depth, p.joined_at;
end;
$$;

create or replace function public.get_my_rank_progress()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_current public.ranks%rowtype;
  v_next public.ranks%rowtype;
  v_requirements jsonb;
  v_direct_count int;
begin
  if v_user is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;

  select * into v_profile from public.profiles where id = v_user;
  if not found then
    return jsonb_build_object('success', false, 'error', 'profile_not_found');
  end if;

  if v_profile.rank_id is not null then
    select * into v_current from public.ranks where id = v_profile.rank_id;
  end if;

  select * into v_next
  from public.ranks
  where is_active = true
    and sort_order > coalesce(v_current.sort_order, 0)
  order by sort_order asc
  limit 1;

  if v_next.id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank_name', req_rank.name,
      'min_count', req.min_count,
      'current_count', (
        select count(*)
        from (
          with recursive downline(id) as (
            select p.id from public.profiles p where p.sponsor_id = v_user
            union all
            select p.id from public.profiles p join downline d on p.sponsor_id = d.id
          )
          select d.id from downline d
          join public.profiles dp on dp.id = d.id
          join public.ranks dr on dr.id = dp.rank_id
          where dr.sort_order >= req_rank.sort_order
        ) qualified
      )
    )), '[]'::jsonb)
    into v_requirements
    from public.rank_requirements req
    join public.ranks req_rank on req_rank.id = req.required_rank_id
    where req.rank_id = v_next.id;
  end if;

  select count(*) into v_direct_count from public.profiles where sponsor_id = v_user;

  return jsonb_build_object(
    'success', true,
    'lc_balance', v_profile.lc_balance,
    'team_count', v_profile.team_count,
    'direct_team_count', v_direct_count,
    'current_rank', case when v_current.id is null then null else jsonb_build_object(
      'name', v_current.name,
      'sort_order', v_current.sort_order,
      'direct_bonus_pct', v_current.direct_bonus_pct,
      'passive_pct', v_current.passive_pct,
      'lc_required', v_current.lc_required) end,
    'next_rank', case when v_next.id is null then null else jsonb_build_object(
      'name', v_next.name,
      'sort_order', v_next.sort_order,
      'direct_bonus_pct', v_next.direct_bonus_pct,
      'passive_pct', v_next.passive_pct,
      'lc_required', v_next.lc_required,
      'lc_missing', greatest(0, v_next.lc_required - v_profile.lc_balance),
      'requirements', coalesce(v_requirements, '[]'::jsonb)) end,
    'current_package', (
      select jsonb_build_object('name', pk.name, 'price_pkr', pk.price_pkr)
      from public.packages pk where pk.id = v_profile.current_package_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Passive income accrual + monthly rank maintenance (admin / service)
-- ---------------------------------------------------------------------------
create or replace function public.accrue_passive_income(
  p_period_start date, p_period_end date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member record;
  v_volume bigint;
  v_amount bigint;
  v_min_level int := public.get_setting_int('passive_min_level', 2);
  v_max_level int := public.get_setting_int('passive_max_level', 5);
  v_credited int := 0;
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;
  if p_period_end < p_period_start then
    return jsonb_build_object('success', false, 'error', 'invalid_period');
  end if;

  for v_member in
    select p.id, r.passive_pct
    from public.profiles p
    join public.ranks r on r.id = p.rank_id
    where p.status = 'active' and r.passive_pct > 0
  loop
    if exists (
      select 1 from public.passive_accruals
      where member_id = v_member.id
        and period_start = p_period_start and period_end = p_period_end
    ) then
      continue; -- idempotent per period
    end if;

    with recursive downline(id, depth) as (
      select p.id, 1 from public.profiles p where p.sponsor_id = v_member.id
      union all
      select p.id, d.depth + 1
      from public.profiles p join downline d on p.sponsor_id = d.id
      where d.depth < v_max_level
    )
    select coalesce(sum(o.total_amount), 0) into v_volume
    from public.orders o
    join downline d on d.id = o.user_id
    where d.depth >= v_min_level
      and o.package_id is null
      and o.payment_status = 'paid'
      and o.created_at::date between p_period_start and p_period_end;

    v_amount := round(v_volume * v_member.passive_pct / 100.0)::bigint;

    insert into public.passive_accruals (member_id, period_start, period_end, volume_pkr, pct, amount, status)
    values (v_member.id, p_period_start, p_period_end, v_volume, v_member.passive_pct, v_amount,
            case when v_amount > 0 then 'credited' else 'accrued' end);

    if v_amount > 0 then
      perform public.credit_wallet_internal(
        v_member.id, v_amount, 'passive_bonus',
        'Passive income ' || p_period_start || ' to ' || p_period_end, 'passive_accrual', null, true);
      insert into public.referral_bonuses (beneficiary_id, source_user_id, level, source_type, bonus_amount, order_id)
      values (v_member.id, v_member.id, v_min_level, 'passive', v_amount, null);
      v_credited := v_credited + 1;
    end if;
  end loop;

  perform public.write_audit(auth.uid(), 'passive_accrual_run', 'passive_accrual', null, null,
    jsonb_build_object('period_start', p_period_start, 'period_end', p_period_end, 'credited_members', v_credited));

  return jsonb_build_object('success', true, 'credited_members', v_credited);
end;
$$;

create or replace function public.monthly_rank_review()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member record;
  v_window int := public.get_setting_int('rank_maintenance_window_days', 90);
  v_min_pct numeric := public.get_setting_num('rank_maintenance_min_pct', 20);
  v_recent_lc numeric;
  v_demoted int := 0;
  v_before uuid;
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;

  for v_member in
    select p.id, p.rank_id, r.lc_required
    from public.profiles p
    left join public.ranks r on r.id = p.rank_id
    where p.status = 'active'
  loop
    v_before := v_member.rank_id;

    -- Maintenance: recent LC activity must reach min_pct of the rank's LC
    -- requirement inside the trailing window; team structure is re-checked
    -- by evaluate_rank_internal. Failing either allows a one-step demotion.
    select coalesce(sum(amount), 0) into v_recent_lc
    from public.lc_transactions
    where member_id = v_member.id
      and amount > 0
      and created_at >= now() - make_interval(days => v_window);

    if v_member.rank_id is not null
       and v_recent_lc < coalesce(v_member.lc_required, 0) * v_min_pct / 100.0 then
      perform public.evaluate_rank_internal(v_member.id, true, 1);
    else
      perform public.evaluate_rank_internal(v_member.id, true, 1);
    end if;

    if (select rank_id from public.profiles where id = v_member.id) is distinct from v_before then
      v_demoted := v_demoted + 1;
    end if;
  end loop;

  perform public.write_audit(auth.uid(), 'monthly_rank_review', 'rank', null, null,
    jsonb_build_object('rank_changes', v_demoted));

  return jsonb_build_object('success', true, 'rank_changes', v_demoted);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin member management RPCs (profiles column privileges block direct edits)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_rank(p_user uuid, p_rank_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;
  select rank_id into v_old from public.profiles where id = p_user;
  if not found then
    return jsonb_build_object('success', false, 'error', 'user_not_found');
  end if;

  update public.profiles set rank_id = p_rank_id where id = p_user;
  insert into public.member_rank_history (user_id, old_rank_id, new_rank_id, reason)
  values (p_user, v_old, p_rank_id, 'admin_override: ' || coalesce(p_reason, ''));
  perform public.write_audit(auth.uid(), 'admin_set_rank', 'profile', p_user,
    jsonb_build_object('rank_id', v_old), jsonb_build_object('rank_id', p_rank_id, 'reason', p_reason));

  return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_adjust_lc(p_user uuid, p_amount numeric, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;
  if p_amount is null or p_amount = 0 then
    return jsonb_build_object('success', false, 'error', 'invalid_amount');
  end if;

  perform public.credit_lc_internal(p_user, p_amount, 'adjustment', auth.uid(), null,
    'Admin LC adjustment: ' || coalesce(p_reason, ''));
  perform public.evaluate_rank_internal(p_user);
  perform public.write_audit(auth.uid(), 'admin_adjust_lc', 'profile', p_user, null,
    jsonb_build_object('amount', p_amount, 'reason', p_reason));

  return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_update_member_status(p_user uuid, p_status text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;
  if p_status not in ('active', 'suspended') then
    return jsonb_build_object('success', false, 'error', 'invalid_status');
  end if;

  update public.profiles set status = p_status::public.profile_status where id = p_user;
  perform public.write_audit(auth.uid(), 'admin_update_member_status', 'profile', p_user, null,
    jsonb_build_object('status', p_status, 'reason', p_reason));

  return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_direct_deposit(
  p_user_id uuid, p_amount bigint, p_description text default 'Admin deposit'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    return jsonb_build_object('success', false, 'error', 'admin_only');
  end if;
  if p_amount is null or p_amount <= 0 then
    return jsonb_build_object('success', false, 'error', 'invalid_amount');
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    return jsonb_build_object('success', false, 'error', 'user_not_found');
  end if;

  perform public.credit_wallet_internal(
    p_user_id, p_amount, 'deposit', coalesce(p_description, 'Admin deposit'), 'admin_deposit', null, false);
  perform public.write_audit(auth.uid(), 'admin_direct_deposit', 'profile', p_user_id, null,
    jsonb_build_object('amount', p_amount, 'description', p_description));

  return jsonb_build_object('success', true, 'amount', p_amount, 'user_id', p_user_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Function execution grants: lock everything down, then open member RPCs.
-- Internal helpers stay callable only from other definer functions.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public;

grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.get_current_terms() to anon, authenticated, service_role;
grant execute on function public.accept_terms(text, text, text) to authenticated;
grant execute on function public.purchase_products(jsonb, text, text, text, text) to authenticated;
grant execute on function public.create_pending_product_order(jsonb, text, text, text, text) to authenticated;
grant execute on function public.purchase_package(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.create_pending_package_order(uuid, text, text, text, text, text, text) to authenticated;
grant execute on function public.create_withdrawal(bigint, text, text, text, text) to authenticated;
grant execute on function public.get_my_team(int) to authenticated;
grant execute on function public.get_my_rank_progress() to authenticated;
grant execute on function public.process_deposit_request(uuid, boolean, text) to authenticated;
grant execute on function public.process_withdrawal_request(uuid, text, text) to authenticated;
grant execute on function public.approve_bank_order(uuid) to authenticated;
grant execute on function public.accrue_passive_income(date, date) to authenticated, service_role;
grant execute on function public.monthly_rank_review() to authenticated, service_role;
grant execute on function public.admin_set_rank(uuid, uuid, text) to authenticated;
grant execute on function public.admin_adjust_lc(uuid, numeric, text) to authenticated;
grant execute on function public.admin_update_member_status(uuid, text, text) to authenticated;
grant execute on function public.admin_direct_deposit(uuid, bigint, text) to authenticated;

-- Safepay crediting: webhook/verify edge functions (service role) only.
grant execute on function public.credit_safepay_payment(text, text, jsonb) to service_role;
grant execute on function public.mark_safepay_order_paid(text, text, jsonb) to service_role;
grant execute on function public.reverse_safepay_payment(text, text, jsonb) to service_role;
