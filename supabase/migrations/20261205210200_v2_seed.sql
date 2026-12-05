-- ============================================================================
-- MountainDweller v2 — seed data
-- ============================================================================
-- Apply AFTER 20261205210000 (schema) and 20261205210100 (functions).
-- Source: owner plan data 2026-12-05 (audit/new-plan-data-from-owner-2026-12-05.md)
-- + live catalogue check 2026-12-03 (14 products).
--
-- Owner CONFIRMED the core rules on 2026-12-05 20:44 PKT (LC = plan
-- price / 10,000 on joinings with buyer Self LC + sponsor LC; product
-- orders earn LC from order value; fixed L1/L2 table on joining
-- payments; rank Direct % on repeat product purchases; Passive % on
-- downline product sales). Values still marked DEFAULT below are the
-- remaining configurable interpretations (Director structure,
-- maintenance window, withdrawal rules). They live in
-- settings/ranks/packages rows so corrections change data, not code.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Business-rule settings (DEFAULTS pending owner confirmation)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description) values
  ('lc_per_10000_pkr', '1', 'DEFAULT: LC earned per Rs. 10,000 of product-order volume (buyer self + upline).'),
  ('lc_upline_levels', '2', 'DEFAULT: LC is credited to L1 and L2 upline members on joining and product orders.'),
  ('passive_min_level', '2', 'DEFAULT: passive income counts downline product volume from this level.'),
  ('passive_max_level', '5', 'DEFAULT: passive income counts downline product volume up to this level.'),
  ('withdrawal_min_pkr', '1000', 'DEFAULT: minimum withdrawal amount (PKR).'),
  ('withdrawal_hold_days', '7', 'DEFAULT: credits become withdrawable after this many days.'),
  ('cooling_off_days', '7', 'DEFAULT: full-refund cooling-off period after joining.'),
  ('buy_back_days', '30', 'DEFAULT: buy-back window for resalable kit products (less bonuses paid).'),
  ('rank_maintenance_window_days', '90', 'DEFAULT: trailing window for rank-maintenance LC activity.'),
  ('rank_maintenance_min_pct', '20', 'DEFAULT: recent LC must reach this % of the rank LC requirement to maintain rank.'),
  ('rank_review_cadence', '"monthly"', 'DEFAULT: rank maintenance is reviewed monthly; demotion max one step per review.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Ranks (owner data 2026-12-05). Director team structure is a DEFAULT.
-- ---------------------------------------------------------------------------
insert into public.ranks (name, sort_order, lc_required, direct_bonus_pct, passive_pct) values
  ('MD Junior', 1, 1, 41, 0),
  ('MD Starter', 2, 10, 42, 0),
  ('MD Explore', 3, 25, 42, 2),
  ('MD Builder', 4, 50, 43, 4),
  ('MD Leader', 5, 100, 43, 6),
  ('MD Mentor', 6, 250, 44, 8),
  ('MD Director', 7, 500, 44, 10),
  ('MD Ambassador', 8, 1000, 45, 12)
on conflict (name) do nothing;

-- Team-structure requirements. A requirement counts downline members holding
-- the named rank or higher.
insert into public.rank_requirements (rank_id, required_rank_id, min_count)
select r.id, req.id, v.min_count
from (values
  ('MD Mentor', 'MD Explore', 2),      -- owner data
  ('MD Mentor', 'MD Leader', 2),       -- owner data
  ('MD Director', 'MD Explore', 3),    -- DEFAULT (owner: "Team Structure Required")
  ('MD Director', 'MD Leader', 2),     -- DEFAULT
  ('MD Director', 'MD Mentor', 1),     -- DEFAULT
  ('MD Ambassador', 'MD Leader', 5),   -- owner data
  ('MD Ambassador', 'MD Mentor', 4),   -- owner data
  ('MD Ambassador', 'MD Director', 2)  -- owner data
) as v(rank_name, required_name, min_count)
join public.ranks r on r.name = v.rank_name
join public.ranks req on req.name = v.required_name
on conflict (rank_id, required_rank_id) do nothing;

-- ---------------------------------------------------------------------------
-- Products (live catalogue 2026-12-03). Journey Box retires with the 5K plan.
-- Descriptions are neutral placeholders; owner to confirm final copy and any
-- efficacy/SPF substantiation before production launch.
-- ---------------------------------------------------------------------------
insert into public.products (name, description, price, is_active, sort_order) values
  ('Premium Glow Box (10K Package)', 'Mountain Dweller premium skincare box.', 10000, true, 1),
  ('Deluxe Journey Box (15K Package)', 'Mountain Dweller deluxe skincare box.', 15000, true, 2),
  ('Cream Nevolis', 'Mountain Dweller skin cream.', 2000, true, 3),
  ('Face Wash', 'Mountain Dweller face wash.', 2000, true, 4),
  ('SNOW MIST FOAMING FACEWASH', 'Mountain Dweller foaming face wash.', 2000, true, 5),
  ('Hair Conditioner', 'Mountain Dweller hair conditioner.', 3000, true, 6),
  ('HAIR ELIXIR SHAMPOO', 'Mountain Dweller hair elixir shampoo.', 2500, true, 7),
  ('MD Shampoo', 'Mountain Dweller shampoo.', 2500, true, 8),
  ('Pure Alpine Glow', 'Mountain Dweller alpine glow skincare.', 2500, true, 9),
  ('Serum Vitamin C', 'Mountain Dweller vitamin C serum.', 3000, true, 10),
  ('Sun Block SPF50', 'Mountain Dweller sun block.', 2000, true, 11),
  ('Urgent Facial', 'Mountain Dweller urgent facial kit.', 2000, true, 12),
  ('Velvet Pearls Exfoliating Scrub', 'Mountain Dweller exfoliating scrub.', 1500, true, 13),
  ('Journey Box', 'Retired with the 5K plan (2026-12-05).', 5000, false, 99)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Joining packages (owner data 2026-12-05). lc_value = price / 10000.
-- 30K / 50K / 100K product composition is TBD by owner/admin: the plans are
-- created now (visible to logged-in members) and kits attach via
-- package_products when the owner composes the bundles.
-- ---------------------------------------------------------------------------
insert into public.packages (name, description, price_pkr, level1_bonus, level2_bonus, lc_value, is_active, sort_order) values
  ('10K Plan', 'Starter kit with the Premium Glow Box.', 10000, 3000, 500, 1, true, 1),
  ('15K Plan', 'Starter kit with the Deluxe Journey Box.', 15000, 6000, 500, 1.5, true, 2),
  ('30K Plan', 'Starter kit — product bundle to be finalized by admin.', 30000, 12000, 1000, 3, true, 3),
  ('50K Plan', 'Starter kit — product bundle to be finalized by admin.', 50000, 21000, 2000, 5, true, 4),
  ('100K Plan', 'Starter kit — product bundle to be finalized by admin.', 100000, 42000, 4000, 10, true, 5)
on conflict (name) do nothing;

insert into public.package_products (package_id, product_id, quantity)
select pk.id, pr.id, 1
from (values
  ('10K Plan', 'Premium Glow Box (10K Package)'),
  ('15K Plan', 'Deluxe Journey Box (15K Package)')
) as v(package_name, product_name)
join public.packages pk on pk.name = v.package_name
join public.products pr on pr.name = v.product_name
on conflict (package_id, product_id) do nothing;

-- ---------------------------------------------------------------------------
-- Distributor terms v1.0 (shown in full before any joining payment).
-- DRAFT pending owner/legal sign-off before production launch.
-- ---------------------------------------------------------------------------
insert into public.terms_documents (version, title, body_md, is_current) values (
  '1.0',
  'MountainDweller Distributor Terms',
  $terms$
# MountainDweller Distributor Terms (Version 1.0)

MountainDweller (Private) Limited, House No. 25, Street 11, Noor Shah Wali Road, Kasur, Punjab, Pakistan. Phone: 0330-4260609.

## 1. Who can join
You must be 18 years or older. A valid CNIC is required before your first withdrawal, and withdrawals are paid only to a bank account in your own name.

## 2. What you are buying
Joining means buying a product starter kit (10K, 15K, 30K, 50K or 100K plan). The kit price, its products and all bonus rules are shown in full before you pay. Creating an account is free; you pay only when you choose a kit.

## 3. Bonuses and LC
When a member you sponsored buys a joining kit, fixed Level 1 and Level 2 bonuses are credited as shown in the plan table. Product orders by your direct referrals earn your rank's Direct Bonus percentage. Ranks from MD Explore upward also earn a Passive percentage on downline product-order volume (Levels 2–5), accrued monthly. LC is earned on joining kits and product orders as described in the Business Plan. Bonuses are credited to your MountainDweller wallet after the payment is verified.

## 4. No income is guaranteed
Bonuses depend on real product sales by you and your team. MountainDweller does not guarantee any income, and examples in the Business Plan are illustrations of the rules, not promises of earnings.

## 5. Cooling-off and buy-back
Within 7 days of joining you may cancel for a full refund of the kit price. Within 30 days of joining, MountainDweller will buy back resalable, unopened kit products at the price paid, less any bonuses already paid on that purchase. After 30 days, refunds follow the published Refund & Cancellation Policy for damaged or incorrect deliveries.

## 6. Rank maintenance
Your rank depends on your LC and your team's rank structure. Ranks are reviewed monthly; if the LC and team-structure requirements are not maintained, your rank may move down by one step per review. Your current rank, LC and progress are always visible in your dashboard.

## 7. Withdrawals
The minimum withdrawal is Rs. 1,000. Bonuses become withdrawable 7 days after they are credited. Withdrawals are reviewed by the company and paid to your verified bank account.

## 8. Fair conduct
You must present MountainDweller products and the business opportunity honestly, without guaranteed-income claims. The company may suspend accounts involved in fraud, fake orders, or misleading recruitment claims.

## 9. Changes
If these terms change, the new version will be published here and you will be asked to accept it before your next joining payment.
$terms$,
  true
)
on conflict (version) do nothing;
