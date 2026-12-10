-- LC on members + packages, and 24-hour withdrawal hold (2026-12-10).
-- Owner decision (via Basharat): LC counts BOTH ways —
--   * Member LC: sponsor earns 1 LC for every new member who signs up
--     through their referral (direct sponsor only).
--   * Package LC: unchanged — joining kits and product orders earn LC by
--     value for buyer, sponsor and Level 2.
-- Rank thresholds unchanged. Existing members are backfilled so sponsors
-- who already brought members receive their member LC.
-- Withdrawal maturity changes from 7 days to 24 hours (hold_days = 1),
-- and Distributor Terms move to v1.1 reflecting both changes.
--
-- RUN ORDER: Part A must run as its own statement first (new enum values
-- cannot be used in the same transaction that adds them). Then Part B.

-- ===== Part A =====
alter type public.lc_source add value if not exists 'member_signup';

-- ===== Part B =====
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

    -- Member LC: direct sponsor earns 1 LC for this new member.
    perform public.credit_lc_internal(
      v_sponsor, 1, 'member_signup', new.id, null, 'Member LC — new member joined');
    perform public.evaluate_rank_internal(v_sponsor);
  end if;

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

-- Backfill member LC for members who already joined (idempotent).
do $$
declare
  r record;
begin
  for r in
    select id, sponsor_id from public.profiles where sponsor_id is not null
  loop
    if not exists (
      select 1 from public.lc_transactions
      where source = 'member_signup' and source_user_id = r.id
    ) then
      perform public.credit_lc_internal(
        r.sponsor_id, 1, 'member_signup', r.id, null, 'Member LC — new member joined');
    end if;
  end loop;

  for r in
    select distinct sponsor_id as id from public.profiles where sponsor_id is not null
  loop
    perform public.evaluate_rank_internal(r.id);
  end loop;
end $$;

-- Withdrawal maturity: 24 hours instead of 7 days.
update public.settings set value = '1' where key = 'withdrawal_hold_days';

-- Distributor Terms v1.1 (member LC + 24-hour withdrawal).
update public.terms_documents set is_current = false where is_current;

insert into public.terms_documents (version, title, body_md, is_current)
select
  '1.1',
  'MountainDweller Distributor Terms',
  replace(
    replace(
      replace(body_md,
        '# MountainDweller Distributor Terms (Version 1.0)',
        '# MountainDweller Distributor Terms (Version 1.1)'),
      'LC is earned on joining kits and product orders as described in the Business Plan.',
      'LC is earned in two ways: 1 LC for every new member who joins through your referral, plus LC on joining kits and product orders as described in the Business Plan.'),
    'Bonuses become withdrawable 7 days after they are credited.',
    'Bonuses become withdrawable 24 hours after they are credited.'),
  true
from public.terms_documents
where version = '1.0'
on conflict (version) do nothing;
