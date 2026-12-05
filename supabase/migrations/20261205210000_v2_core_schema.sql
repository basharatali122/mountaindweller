-- ============================================================================
-- MountainDweller v2 — core schema (FRESH PROJECT ONLY)
-- ============================================================================
-- Apply order:
--   1. 20261205210000_v2_core_schema.sql   (this file: tables, RLS, storage)
--   2. 20261205210100_v2_functions.sql     (RPCs, triggers)
--   3. 20261205210200_v2_seed.sql          (settings, ranks, products, packages, terms)
--
-- This schema is designed for a brand-new Supabase project (fresh start,
-- everyone re-registers). Do NOT apply it to the old MountainDweller project
-- (xqyiqzqgshjibxdujzvv) or to any other existing project.
--
-- Security baseline: the Dec 3 audit Batch A fixes are designed in from day
-- one (auth.uid()-guarded RPCs, quantity/total validation, profile column
-- privileges, private payment-proofs bucket, CHECK constraints, FOR UPDATE
-- wallet locks, idempotent Safepay crediting). Money is integer PKR (bigint).
-- LC is numeric (fractions allowed, e.g. 15K plan = 1.5 LC).
--
-- Business-rule defaults live in public.settings + public.ranks so owner
-- confirmations change data, not code. Defaults pending owner confirmation
-- are listed in audit/new-database-plan.md.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'member');
create type public.profile_status as enum ('active', 'suspended');
create type public.order_status as enum ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded', 'partially_refunded');
create type public.payment_method as enum ('wallet', 'safepay', 'bank_transfer');
create type public.request_status as enum ('pending', 'approved', 'rejected');
create type public.bonus_source as enum ('joining', 'product', 'passive');
create type public.lc_source as enum ('joining_self', 'joining_sponsor', 'product_self', 'product_sponsor', 'adjustment', 'reversal');
create type public.txn_type as enum (
  'deposit', 'withdrawal', 'withdrawal_hold', 'withdrawal_release',
  'package_purchase', 'product_purchase', 'referral_bonus', 'passive_bonus',
  'safepay_credit', 'refund', 'adjustment'
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- NOTE: public.has_role() is defined further below, after the user_roles
-- table exists (SQL-language functions are validated at creation time).

-- ---------------------------------------------------------------------------
-- Settings (configurable business rules; see seed file for defaults)
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Ranks + team-structure requirements
-- ---------------------------------------------------------------------------
create table public.ranks (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null unique check (sort_order > 0),
  lc_required numeric not null default 0 check (lc_required >= 0),
  direct_bonus_pct numeric not null default 0 check (direct_bonus_pct >= 0 and direct_bonus_pct <= 100),
  passive_pct numeric not null default 0 check (passive_pct >= 0 and passive_pct <= 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rank_requirements (
  id uuid primary key default gen_random_uuid(),
  rank_id uuid not null references public.ranks(id) on delete cascade,
  required_rank_id uuid not null references public.ranks(id) on delete cascade,
  min_count int not null check (min_count > 0),
  unique (rank_id, required_rank_id),
  check (rank_id <> required_rank_id)
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price bigint not null check (price > 0),
  features text[] not null default '{}',
  image_url text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  price_pkr bigint not null check (price_pkr > 0),
  level1_bonus bigint not null default 0 check (level1_bonus >= 0),
  level2_bonus bigint not null default 0 check (level2_bonus >= 0),
  lc_value numeric not null default 0 check (lc_value >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.package_products (
  package_id uuid not null references public.packages(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity int not null default 1 check (quantity >= 1 and quantity <= 100),
  primary key (package_id, product_id)
);

-- Public-safe view: anonymous visitors read kit name/price only.
-- Bonus and LC columns are never exposed to the anon role.
create view public.packages_public as
  select id, name, description, price_pkr, is_active, sort_order
  from public.packages
  where is_active = true;

-- ---------------------------------------------------------------------------
-- Members
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  city text,
  sponsor_id uuid references public.profiles(id) on delete set null,
  referral_code text not null unique,
  current_package_id uuid references public.packages(id) on delete set null,
  rank_id uuid references public.ranks(id) on delete set null,
  lc_balance numeric not null default 0 check (lc_balance >= 0),
  team_count int not null default 0 check (team_count >= 0),
  status public.profile_status not null default 'active',
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sponsor_id is null or sponsor_id <> id)
);

create index profiles_sponsor_idx on public.profiles (sponsor_id);
create index profiles_rank_idx on public.profiles (rank_id);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  primary key (user_id, role)
);

create table public.member_payout_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  cnic text check (cnic is null or cnic ~ '^[0-9]{13}$'),
  bank_name text,
  account_title text,
  account_number text,
  updated_at timestamptz not null default now()
);

-- Direct sponsor links (level 1). Deeper levels are derived from the
-- profiles.sponsor_id parent pointer with a recursive CTE (get_my_team).
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_id uuid not null unique references public.profiles(id) on delete cascade,
  level int not null default 1 check (level = 1),
  created_at timestamptz not null default now(),
  check (referrer_id <> referred_id)
);

-- ---------------------------------------------------------------------------
-- Money: wallet cache + append-only ledger
-- ---------------------------------------------------------------------------
create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  held_amount bigint not null default 0 check (held_amount >= 0),
  total_earned bigint not null default 0 check (total_earned >= 0),
  total_withdrawn bigint not null default 0 check (total_withdrawn >= 0),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.txn_type not null,
  amount bigint not null check (amount <> 0),
  balance_after bigint not null check (balance_after >= 0),
  description text,
  reference_type text,
  reference_id uuid,
  created_at timestamptz not null default now()
);

create index transactions_user_idx on public.transactions (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  package_id uuid references public.packages(id) on delete restrict,
  status public.order_status not null default 'pending',
  payment_method public.payment_method not null default 'wallet',
  payment_status public.payment_status not null default 'pending',
  total_amount bigint not null check (total_amount > 0),
  refunded_amount bigint not null default 0 check (refunded_amount >= 0 and refunded_amount <= total_amount),
  delivery_address text,
  delivery_phone text,
  delivery_city text,
  delivery_notes text,
  safepay_tracker text unique,
  joining_benefits_credited_at timestamptz,
  product_benefits_credited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, payment_status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price bigint not null check (unit_price >= 0),
  quantity int not null check (quantity >= 1 and quantity <= 100),
  line_total bigint generated always as (unit_price * quantity) stored,
  created_at timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);

-- ---------------------------------------------------------------------------
-- Bonuses, LC ledger, rank history, passive accruals
-- ---------------------------------------------------------------------------
create table public.referral_bonuses (
  id uuid primary key default gen_random_uuid(),
  beneficiary_id uuid not null references public.profiles(id) on delete restrict,
  source_user_id uuid not null references public.profiles(id) on delete restrict,
  level int not null check (level >= 1 and level <= 5),
  source_type public.bonus_source not null,
  bonus_amount bigint not null check (bonus_amount > 0),
  order_id uuid references public.orders(id) on delete set null,
  status text not null default 'credited' check (status in ('credited', 'reversed')),
  created_at timestamptz not null default now()
);

create index referral_bonuses_beneficiary_idx on public.referral_bonuses (beneficiary_id, created_at desc);
create index referral_bonuses_order_idx on public.referral_bonuses (order_id);

create table public.lc_transactions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete restrict,
  amount numeric not null check (amount <> 0),
  source public.lc_source not null,
  source_user_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  description text,
  created_at timestamptz not null default now()
);

create index lc_transactions_member_idx on public.lc_transactions (member_id, created_at desc);

create table public.member_rank_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  old_rank_id uuid references public.ranks(id) on delete set null,
  new_rank_id uuid references public.ranks(id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table public.passive_accruals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  volume_pkr bigint not null default 0 check (volume_pkr >= 0),
  pct numeric not null check (pct >= 0 and pct <= 100),
  amount bigint not null default 0 check (amount >= 0),
  status text not null default 'accrued' check (status in ('accrued', 'credited', 'reversed')),
  created_at timestamptz not null default now(),
  check (period_end >= period_start),
  unique (member_id, period_start, period_end)
);

-- ---------------------------------------------------------------------------
-- Deposits & withdrawals
-- ---------------------------------------------------------------------------
create table public.deposit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount bigint not null check (amount > 0),
  bank_reference text,
  payment_proof_path text,
  status public.request_status not null default 'pending',
  admin_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount bigint not null check (amount > 0),
  bank_name text not null,
  account_title text not null,
  account_number text not null,
  status public.request_status not null default 'pending',
  admin_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Safepay
-- ---------------------------------------------------------------------------
create table public.safepay_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  tracker text not null unique,
  amount_pkr bigint not null check (amount_pkr > 0),
  currency text not null default 'PKR' check (currency = 'PKR'),
  purpose text not null check (purpose in ('wallet_topup', 'product_order', 'package_joining')),
  merchant_order_id text,
  state text,
  raw jsonb,
  credited_at timestamptz,
  reversed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.safepay_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text unique,
  tracker text,
  event_type text,
  payload jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Contact, terms, audit
-- ---------------------------------------------------------------------------
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text not null,
  city text not null,
  interest text not null,
  message text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.terms_documents (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  title text not null,
  body_md text not null,
  effective_at timestamptz not null default now(),
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index terms_one_current_idx
  on public.terms_documents (is_current) where is_current = true;

create table public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  terms_version text not null references public.terms_documents(version) on delete restrict,
  context text not null check (context in ('signup', 'package_joining', 'product_order')),
  user_agent text,
  accepted_at timestamptz not null default now(),
  unique (user_id, terms_version, context)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- Role check used by RLS policies (defined after user_roles exists).
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger trg_settings_updated before update on public.settings
  for each row execute function public.set_updated_at();
create trigger trg_ranks_updated before update on public.ranks
  for each row execute function public.set_updated_at();
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();
create trigger trg_packages_updated before update on public.packages
  for each row execute function public.set_updated_at();
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trg_payout_updated before update on public.member_payout_details
  for each row execute function public.set_updated_at();
create trigger trg_wallets_updated before update on public.wallets
  for each row execute function public.set_updated_at();
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.set_updated_at();
create trigger trg_deposits_updated before update on public.deposit_requests
  for each row execute function public.set_updated_at();
create trigger trg_withdrawals_updated before update on public.withdrawals
  for each row execute function public.set_updated_at();
create trigger trg_safepay_updated before update on public.safepay_transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.settings enable row level security;
alter table public.ranks enable row level security;
alter table public.rank_requirements enable row level security;
alter table public.products enable row level security;
alter table public.packages enable row level security;
alter table public.package_products enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.member_payout_details enable row level security;
alter table public.referrals enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.referral_bonuses enable row level security;
alter table public.lc_transactions enable row level security;
alter table public.member_rank_history enable row level security;
alter table public.passive_accruals enable row level security;
alter table public.deposit_requests enable row level security;
alter table public.withdrawals enable row level security;
alter table public.safepay_transactions enable row level security;
alter table public.safepay_webhook_events enable row level security;
alter table public.contact_messages enable row level security;
alter table public.terms_documents enable row level security;
alter table public.terms_acceptances enable row level security;
alter table public.audit_log enable row level security;

-- Settings: members may read business rules; only admins change them.
create policy settings_select_authenticated on public.settings
  for select to authenticated using (true);
create policy settings_admin_all on public.settings
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Ranks: members only (compensation data stays behind login).
create policy ranks_select_authenticated on public.ranks
  for select to authenticated using (true);
create policy ranks_admin_all on public.ranks
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create policy rank_requirements_select_authenticated on public.rank_requirements
  for select to authenticated using (true);
create policy rank_requirements_admin_all on public.rank_requirements
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Products: public catalogue.
create policy products_select_public on public.products
  for select to anon, authenticated using (is_active = true);
create policy products_admin_all on public.products
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Packages: full rows (with bonuses) for members only; anon uses the view.
create policy packages_select_authenticated on public.packages
  for select to authenticated using (true);
create policy packages_admin_all on public.packages
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Kit contents are public product information.
create policy package_products_select_public on public.package_products
  for select to anon, authenticated using (true);
create policy package_products_admin_all on public.package_products
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Profiles: own row only (team visibility goes through get_my_team RPC).
-- Column privileges below limit self-service updates to name/phone/city.
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_select_admin on public.profiles
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, city) on public.profiles to authenticated;

-- Roles: read own; writes only via service role / admin RPCs.
create policy user_roles_select_own on public.user_roles
  for select to authenticated using (user_id = auth.uid());
create policy user_roles_select_admin on public.user_roles
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy user_roles_admin_write on public.user_roles
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Payout details: own row, admin can read for processing withdrawals.
create policy payout_select_own on public.member_payout_details
  for select to authenticated using (user_id = auth.uid());
create policy payout_insert_own on public.member_payout_details
  for insert to authenticated with check (user_id = auth.uid());
create policy payout_update_own on public.member_payout_details
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy payout_select_admin on public.member_payout_details
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Referrals: either side of the link may read it; admin reads all.
create policy referrals_select_party on public.referrals
  for select to authenticated
  using (referrer_id = auth.uid() or referred_id = auth.uid());
create policy referrals_select_admin on public.referrals
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Wallets & ledger: read own; no client writes (RPCs only).
create policy wallets_select_own on public.wallets
  for select to authenticated using (user_id = auth.uid());
create policy wallets_select_admin on public.wallets
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy transactions_select_own on public.transactions
  for select to authenticated using (user_id = auth.uid());
create policy transactions_select_admin on public.transactions
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.wallets from authenticated, anon;
revoke insert, update, delete on public.transactions from authenticated, anon;

-- Orders: read own; admin manages fulfilment status. Creation and payment
-- transitions happen only through RPCs (server-side pricing + benefits).
create policy orders_select_own on public.orders
  for select to authenticated using (user_id = auth.uid());
create policy orders_admin_all on public.orders
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
revoke insert, delete on public.orders from authenticated, anon;

create policy order_items_select_own on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy order_items_select_admin on public.order_items
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.order_items from authenticated, anon;

-- Bonuses / LC / rank history / passive: read own; admin reads all.
create policy bonuses_select_own on public.referral_bonuses
  for select to authenticated using (beneficiary_id = auth.uid());
create policy bonuses_select_admin on public.referral_bonuses
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy lc_select_own on public.lc_transactions
  for select to authenticated using (member_id = auth.uid());
create policy lc_select_admin on public.lc_transactions
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy rank_history_select_own on public.member_rank_history
  for select to authenticated using (user_id = auth.uid());
create policy rank_history_select_admin on public.member_rank_history
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy passive_select_own on public.passive_accruals
  for select to authenticated using (member_id = auth.uid());
create policy passive_select_admin on public.passive_accruals
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.referral_bonuses from authenticated, anon;
revoke insert, update, delete on public.lc_transactions from authenticated, anon;
revoke insert, update, delete on public.member_rank_history from authenticated, anon;
revoke insert, update, delete on public.passive_accruals from authenticated, anon;

-- Deposits: member creates a pending request; admin processes via RPC.
create policy deposits_select_own on public.deposit_requests
  for select to authenticated using (user_id = auth.uid());
create policy deposits_insert_own on public.deposit_requests
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');
create policy deposits_select_admin on public.deposit_requests
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke update, delete on public.deposit_requests from authenticated, anon;

-- Withdrawals: read own; creation/processing only through RPCs (hold logic).
create policy withdrawals_select_own on public.withdrawals
  for select to authenticated using (user_id = auth.uid());
create policy withdrawals_select_admin on public.withdrawals
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.withdrawals from authenticated, anon;

-- Safepay: member reads own transactions; webhook events are admin-only.
create policy safepay_tx_select_own on public.safepay_transactions
  for select to authenticated using (user_id = auth.uid());
create policy safepay_tx_select_admin on public.safepay_transactions
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy safepay_events_select_admin on public.safepay_webhook_events
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.safepay_transactions from authenticated, anon;
revoke insert, update, delete on public.safepay_webhook_events from authenticated, anon;

-- Contact messages: anyone may send; only admin reads.
create policy contact_insert_public on public.contact_messages
  for insert to anon, authenticated with check (true);
create policy contact_admin_all on public.contact_messages
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Terms: legal text is public; acceptances are private.
create policy terms_select_public on public.terms_documents
  for select to anon, authenticated using (true);
create policy terms_admin_all on public.terms_documents
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create policy acceptances_select_own on public.terms_acceptances
  for select to authenticated using (user_id = auth.uid());
create policy acceptances_select_admin on public.terms_acceptances
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.terms_acceptances from authenticated, anon;

-- Audit log: admin read only.
create policy audit_select_admin on public.audit_log
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));
revoke insert, update, delete on public.audit_log from authenticated, anon;

-- ---------------------------------------------------------------------------
-- Table grants (RLS still applies on top of these)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on public.products, public.package_products, public.packages_public, public.terms_documents to anon;
grant insert on public.contact_messages to anon;

grant select on public.settings, public.ranks, public.rank_requirements,
  public.products, public.packages, public.package_products, public.packages_public,
  public.user_roles, public.member_payout_details, public.referrals,
  public.wallets, public.transactions, public.orders, public.order_items,
  public.referral_bonuses, public.lc_transactions, public.member_rank_history,
  public.passive_accruals, public.deposit_requests, public.withdrawals,
  public.safepay_transactions, public.safepay_webhook_events,
  public.contact_messages, public.terms_documents, public.terms_acceptances,
  public.audit_log
  to authenticated;
grant insert on public.contact_messages, public.deposit_requests, public.member_payout_details to authenticated;
grant update on public.member_payout_details to authenticated;
grant update on public.products, public.packages, public.package_products,
  public.ranks, public.rank_requirements, public.settings, public.orders,
  public.contact_messages, public.terms_documents
  to authenticated;
grant insert on public.products, public.packages, public.package_products,
  public.ranks, public.rank_requirements, public.terms_documents, public.user_roles
  to authenticated;
grant delete on public.products, public.packages, public.package_products,
  public.ranks, public.rank_requirements, public.user_roles
  to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private payment proofs (Batch A C-04 designed in), public images
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy payment_proofs_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy payment_proofs_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy payment_proofs_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'payment-proofs' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'payment-proofs' and public.has_role(auth.uid(), 'admin'));

create policy product_images_select_public on storage.objects
  for select to anon, authenticated using (bucket_id = 'product-images');
create policy product_images_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'product-images' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'product-images' and public.has_role(auth.uid(), 'admin'));
