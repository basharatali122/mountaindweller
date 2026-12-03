-- ============================================================================
-- Security Batch A (audit findings C-01, C-02, C-03, C-04, H-02 DB side,
-- H-03, H-04) -- MountainDweller
--
-- DRAFT - MUST diff live Supabase pg_proc / pg_policies / storage definitions
-- before applying. This migration was written from the migrations committed
-- in this repo (latest: purchase_package 20260115171219, purchase_products
-- 20260116102611, make_direct_investment 20260114074159). The live database
-- may differ if anything was changed out of band. No live exploitation was
-- tested; findings are code-logic proofs. See
-- ~/workspace/mountaindweller/audit/batch-a-apply-checklist.md for the
-- live-diff queries, pre-checks, hostile-input tests and rollback notes.
--
-- Contents:
--   1. purchase_package: auth.uid() guard + wallet FOR UPDATE + EXECUTE grants
--   2. purchase_products: auth guard + FOR UPDATE + quantity 1..100 validation
--      + total > 0 + 500 PKR product bonus only on a real product purchase
--   3. make_direct_investment: auth guard + EXECUTE grants (FOR UPDATE kept)
--   4. profiles: column-level UPDATE privileges (full_name, phone, city only)
--   5. payment-proofs bucket: private + owner/admin SELECT policies restored
--   6. CHECK constraints: amounts / balance / quantity / order totals
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. purchase_package (C-01, H-04)
--    Body copied from 20260115171219 (latest) with two patches:
--      a) auth guard at the top (return style matches existing json errors)
--      b) wallet SELECT ... FOR UPDATE
--    Everything else is identical to the latest committed version.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_package(p_user_id uuid, p_package_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_package packages%ROWTYPE;
  v_wallet wallets%ROWTYPE;
  v_profile profiles%ROWTYPE;
  v_referrer_id uuid;
  v_level2_referrer_id uuid;
  v_level3_referrer_id uuid;
  v_order_id uuid;
  v_already_purchased boolean;
BEGIN
  -- Security Batch A (C-01): caller may only spend their own wallet.
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RETURN json_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  -- Get package details
  SELECT * INTO v_package FROM packages WHERE id = p_package_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Package not found or inactive');
  END IF;

  -- Get user wallet (Security Batch A H-04: lock the row so concurrent
  -- purchases cannot both pass the balance check against the same balance)
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  -- Check sufficient balance
  IF v_wallet.balance < v_package.investment_amount THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  -- Get user profile
  SELECT * INTO v_profile FROM profiles WHERE id = p_user_id;

  -- Check if user already purchased THIS specific package
  SELECT EXISTS(
    SELECT 1 FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.user_id = p_user_id AND oi.product_id = p_package_id
  ) INTO v_already_purchased;

  IF v_already_purchased THEN
    RETURN json_build_object('success', false, 'error', 'You already purchased this package');
  END IF;

  -- Deduct from wallet
  UPDATE wallets SET balance = balance - v_package.investment_amount, updated_at = now() WHERE user_id = p_user_id;

  -- Update profile with package (keep for backward compatibility, stores last purchased)
  UPDATE profiles SET package_id = p_package_id, updated_at = now() WHERE id = p_user_id;

  -- Record transaction
  INSERT INTO transactions (user_id, type, amount, description)
  VALUES (p_user_id, 'purchase', -v_package.investment_amount, 'Package purchase: ' || v_package.name);

  -- Create order record for the package
  INSERT INTO orders (user_id, total_amount, status)
  VALUES (p_user_id, v_package.investment_amount, 'completed')
  RETURNING id INTO v_order_id;

  -- Create order item for the package
  INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
  VALUES (v_order_id, p_package_id, v_package.name || ' Package', 1, v_package.investment_amount, v_package.investment_amount);

  -- Update referral to paid status
  UPDATE referrals SET is_paid = true WHERE referred_id = p_user_id;

  -- Get Level 1 referrer
  v_referrer_id := v_profile.referred_by;

  -- Distribute Level 1 bonus
  IF v_referrer_id IS NOT NULL AND v_package.level1_bonus > 0 THEN
    UPDATE wallets SET balance = balance + v_package.level1_bonus, total_earned = total_earned + v_package.level1_bonus, updated_at = now() WHERE user_id = v_referrer_id;

    INSERT INTO transactions (user_id, type, amount, reference_id, description)
    VALUES (v_referrer_id, 'referral_bonus', v_package.level1_bonus, p_user_id, 'Level 1 package bonus from ' || v_profile.email);

    INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
    VALUES (p_user_id, v_referrer_id, 1, v_package.level1_bonus, 'package', v_package.investment_amount, p_package_id);

    -- Get Level 2 referrer
    SELECT referred_by INTO v_level2_referrer_id FROM profiles WHERE id = v_referrer_id;

    -- Distribute Level 2 bonus
    IF v_level2_referrer_id IS NOT NULL AND v_package.level2_bonus > 0 THEN
      UPDATE wallets SET balance = balance + v_package.level2_bonus, total_earned = total_earned + v_package.level2_bonus, updated_at = now() WHERE user_id = v_level2_referrer_id;

      INSERT INTO transactions (user_id, type, amount, reference_id, description)
      VALUES (v_level2_referrer_id, 'referral_bonus', v_package.level2_bonus, p_user_id, 'Level 2 package bonus from ' || v_profile.email);

      INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
      VALUES (p_user_id, v_level2_referrer_id, 2, v_package.level2_bonus, 'package', v_package.investment_amount, p_package_id);

      -- Get Level 3 referrer
      SELECT referred_by INTO v_level3_referrer_id FROM profiles WHERE id = v_level2_referrer_id;

      -- Distribute Level 3 bonus
      IF v_level3_referrer_id IS NOT NULL AND v_package.level3_bonus > 0 THEN
        UPDATE wallets SET balance = balance + v_package.level3_bonus, total_earned = total_earned + v_package.level3_bonus, updated_at = now() WHERE user_id = v_level3_referrer_id;

        INSERT INTO transactions (user_id, type, amount, reference_id, description)
        VALUES (v_level3_referrer_id, 'referral_bonus', v_package.level3_bonus, p_user_id, 'Level 3 package bonus from ' || v_profile.email);

        INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
        VALUES (p_user_id, v_level3_referrer_id, 3, v_package.level3_bonus, 'package', v_package.investment_amount, p_package_id);
      END IF;
    END IF;
  END IF;

  RETURN json_build_object('success', true, 'message', 'Package purchased successfully');
END;
$$;

-- Security Batch A (C-01): Postgres grants EXECUTE to PUBLIC by default and
-- no REVOKE existed for this function. Restrict to authenticated callers
-- (the auth.uid() guard above then binds them to their own wallet).
REVOKE ALL ON FUNCTION public.purchase_package(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_package(uuid, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. purchase_products (C-01, C-02, H-04)
--    Body copied from 20260116102611 (latest) with patches:
--      a) auth guard at the top
--      b) wallet SELECT ... FOR UPDATE
--      c) per-item quantity validated as an integer 1..100 in the totals loop
--         (missing quantity keeps the old package default of 1; an explicit
--         0, negative, >100 or non-integer quantity is rejected)
--      d) v_total_amount <= 0 rejected before any wallet movement
--      e) 500 PKR product-referral bonus only when at least one product
--         (non-package) line with quantity >= 1 was purchased and total > 0
--      f) order-item insert reuses the validated quantity (COALESCE 1)
--    Pricing still comes from DB tables server-side (unchanged).
--    Note (pre-existing behaviour, intentionally unchanged): a package line
--    with quantity > 1 is charged investment_amount * quantity in the total
--    but inserted as a single package order item with one bonus payout.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_products(
  p_user_id uuid,
  p_items jsonb,
  p_delivery_address text DEFAULT NULL,
  p_delivery_phone text DEFAULT NULL,
  p_delivery_city text DEFAULT NULL,
  p_delivery_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_wallet wallets%ROWTYPE;
  v_profile profiles%ROWTYPE;
  v_total_amount integer := 0;
  v_order_id uuid;
  v_item jsonb;
  v_product products%ROWTYPE;
  v_package packages%ROWTYPE;
  v_referrer_id uuid;
  v_level2_referrer_id uuid;
  v_level3_referrer_id uuid;
  v_product_referral_bonus integer := 500;
  v_item_type text;
  v_item_id uuid;
  v_item_name text;
  v_item_price integer;
  v_already_purchased boolean;
  v_quantity integer;
  v_has_product boolean := false;
BEGIN
  -- Security Batch A (C-01): caller may only spend their own wallet.
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RETURN json_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  -- Validate cart is not empty
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RETURN json_build_object('success', false, 'error', 'Cart cannot be empty');
  END IF;

  -- Get user wallet (Security Batch A H-04: lock the row for the whole
  -- transaction so concurrent purchases cannot double-spend one balance)
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  -- Get user profile
  SELECT * INTO v_profile FROM profiles WHERE id = p_user_id;

  -- Calculate total amount and validate items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (v_item->>'product_id')::uuid;

    -- Security Batch A (C-02): quantity must be an integer 1..100.
    -- A missing quantity keeps the previous default of 1; an explicit 0,
    -- negative, over-cap or non-integer quantity is rejected. Without this,
    -- quantity 0 made packages free and negative quantities inflated wallets.
    BEGIN
      v_quantity := COALESCE((v_item->>'quantity')::integer, 1);
    EXCEPTION WHEN others THEN
      RETURN json_build_object('success', false, 'error', 'Invalid quantity');
    END;
    IF v_quantity < 1 OR v_quantity > 100 THEN
      RETURN json_build_object('success', false, 'error', 'Invalid quantity. Must be between 1 and 100');
    END IF;

    -- Check if it's a package first
    SELECT * INTO v_package FROM packages WHERE id = v_item_id AND is_active = true;

    IF FOUND THEN
      -- It's a package - check if already purchased
      SELECT EXISTS(
        SELECT 1 FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = p_user_id AND oi.product_id = v_item_id
      ) INTO v_already_purchased;

      IF v_already_purchased THEN
        RETURN json_build_object('success', false, 'error', 'You already purchased the ' || v_package.name || ' package');
      END IF;

      v_total_amount := v_total_amount + (v_package.investment_amount * v_quantity);
    ELSE
      -- Check if it's a product
      SELECT * INTO v_product FROM products WHERE id = v_item_id AND is_active = true;
      IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'Product not found: ' || v_item_id);
      END IF;
      v_total_amount := v_total_amount + (v_product.price * v_quantity);
      v_has_product := true;
    END IF;
  END LOOP;

  -- Security Batch A (C-02): a zero/negative total must never reach the
  -- wallet deduction (defense in depth behind the quantity validation).
  IF v_total_amount IS NULL OR v_total_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid order total');
  END IF;

  -- Check sufficient balance
  IF v_wallet.balance < v_total_amount THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient balance. Required: ' || v_total_amount || ', Available: ' || v_wallet.balance);
  END IF;

  -- Deduct from wallet
  UPDATE wallets SET balance = balance - v_total_amount, updated_at = now() WHERE user_id = p_user_id;

  -- Record transaction
  INSERT INTO transactions (user_id, type, amount, description)
  VALUES (p_user_id, 'purchase', -v_total_amount, 'Order purchase');

  -- Create order
  INSERT INTO orders (user_id, total_amount, status, delivery_address, delivery_phone, delivery_city, delivery_notes)
  VALUES (p_user_id, v_total_amount, 'pending', p_delivery_address, p_delivery_phone, p_delivery_city, p_delivery_notes)
  RETURNING id INTO v_order_id;

  -- Create order items and handle referral bonuses
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (v_item->>'product_id')::uuid;
    -- Quantity was validated 1..100 in the totals loop above; re-read it
    -- with the same default so inserts can never see 0/negative/NULL.
    v_quantity := COALESCE((v_item->>'quantity')::integer, 1);

    -- Check if it's a package
    SELECT * INTO v_package FROM packages WHERE id = v_item_id AND is_active = true;

    IF FOUND THEN
      -- Insert package order item
      INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
      VALUES (v_order_id, v_package.id, v_package.name || ' Package', 1, v_package.investment_amount, v_package.investment_amount);

      -- Update profile with package (for backward compatibility)
      UPDATE profiles SET package_id = v_package.id, updated_at = now() WHERE id = p_user_id;

      -- Update referral to paid status
      UPDATE referrals SET is_paid = true WHERE referred_id = p_user_id;

      -- Get Level 1 referrer for package bonus
      v_referrer_id := v_profile.referred_by;

      -- Distribute package referral bonuses (3 levels)
      IF v_referrer_id IS NOT NULL AND v_package.level1_bonus > 0 THEN
        UPDATE wallets SET balance = balance + v_package.level1_bonus, total_earned = total_earned + v_package.level1_bonus, updated_at = now() WHERE user_id = v_referrer_id;

        INSERT INTO transactions (user_id, type, amount, reference_id, description)
        VALUES (v_referrer_id, 'referral_bonus', v_package.level1_bonus, p_user_id, 'Level 1 package bonus from ' || v_profile.email);

        INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
        VALUES (p_user_id, v_referrer_id, 1, v_package.level1_bonus, 'package', v_package.investment_amount, v_package.id);

        -- Get Level 2 referrer
        SELECT referred_by INTO v_level2_referrer_id FROM profiles WHERE id = v_referrer_id;

        IF v_level2_referrer_id IS NOT NULL AND v_package.level2_bonus > 0 THEN
          UPDATE wallets SET balance = balance + v_package.level2_bonus, total_earned = total_earned + v_package.level2_bonus, updated_at = now() WHERE user_id = v_level2_referrer_id;

          INSERT INTO transactions (user_id, type, amount, reference_id, description)
          VALUES (v_level2_referrer_id, 'referral_bonus', v_package.level2_bonus, p_user_id, 'Level 2 package bonus from ' || v_profile.email);

          INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
          VALUES (p_user_id, v_level2_referrer_id, 2, v_package.level2_bonus, 'package', v_package.investment_amount, v_package.id);

          -- Get Level 3 referrer
          SELECT referred_by INTO v_level3_referrer_id FROM profiles WHERE id = v_level2_referrer_id;

          IF v_level3_referrer_id IS NOT NULL AND v_package.level3_bonus > 0 THEN
            UPDATE wallets SET balance = balance + v_package.level3_bonus, total_earned = total_earned + v_package.level3_bonus, updated_at = now() WHERE user_id = v_level3_referrer_id;

            INSERT INTO transactions (user_id, type, amount, reference_id, description)
            VALUES (v_level3_referrer_id, 'referral_bonus', v_package.level3_bonus, p_user_id, 'Level 3 package bonus from ' || v_profile.email);

            INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
            VALUES (p_user_id, v_level3_referrer_id, 3, v_package.level3_bonus, 'package', v_package.investment_amount, v_package.id);
          END IF;
        END IF;
      END IF;
    ELSE
      -- It's a regular product
      SELECT * INTO v_product FROM products WHERE id = v_item_id;
      INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
      VALUES (v_order_id, v_product.id, v_product.name, v_quantity, v_product.price, v_product.price * v_quantity);
    END IF;
  END LOOP;

  -- Get Level 1 referrer for product bonus (500 PKR flat for any product purchase)
  -- Security Batch A (C-02): pay it only when at least one real product line
  -- was bought and the order total is positive. Previously it fired on any
  -- cart (including package-only and zero/negative totals).
  v_referrer_id := v_profile.referred_by;

  IF v_referrer_id IS NOT NULL AND v_has_product AND v_total_amount > 0 THEN
    UPDATE wallets SET balance = balance + v_product_referral_bonus, total_earned = total_earned + v_product_referral_bonus, updated_at = now() WHERE user_id = v_referrer_id;

    INSERT INTO transactions (user_id, type, amount, reference_id, description)
    VALUES (v_referrer_id, 'referral_bonus', v_product_referral_bonus, p_user_id, 'Order purchase bonus from ' || v_profile.email);

    INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
    VALUES (p_user_id, v_referrer_id, 1, v_product_referral_bonus, 'product', v_total_amount, v_order_id);
  END IF;

  RETURN json_build_object('success', true, 'message', 'Order placed successfully', 'order_id', v_order_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.purchase_products(uuid, jsonb, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_products(uuid, jsonb, text, text, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. make_direct_investment (C-01)
--    Body copied from 20260114074159 "Fix 2" (latest) with one patch: the
--    auth guard at the top. The wallet SELECT ... FOR UPDATE and the
--    p_amount IN (5000, 10000, 15000) validation already existed and are kept.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.make_direct_investment(p_user_id UUID, p_amount INTEGER)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wallet RECORD;
  v_existing_package UUID;
  v_existing_investment UUID;
  v_bonus_percentage INTEGER;
  v_level1_referrer_id UUID;
  v_level2_referrer_id UUID;
  v_level1_bonus INTEGER;
  v_level2_bonus INTEGER;
  v_investor_email TEXT;
  v_investment_id UUID;
BEGIN
  -- Security Batch A (C-01): caller may only invest from their own wallet.
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RETURN json_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  -- Check if user already has a package
  SELECT package_id INTO v_existing_package FROM profiles WHERE id = p_user_id;
  IF v_existing_package IS NOT NULL THEN
    RETURN json_build_object('success', false, 'error', 'You already have an active package. Direct investment is only for users without packages.');
  END IF;

  -- Check if user already has an investment
  SELECT id INTO v_existing_investment FROM investments WHERE user_id = p_user_id AND status = 'active';
  IF v_existing_investment IS NOT NULL THEN
    RETURN json_build_object('success', false, 'error', 'You already have an active investment.');
  END IF;

  -- Validate investment amount
  IF p_amount NOT IN (5000, 10000, 15000) THEN
    RETURN json_build_object('success', false, 'error', 'Invalid investment amount. Choose 5,000, 10,000, or 15,000 PKR');
  END IF;

  -- Determine bonus percentage (for referral calculation reference only)
  IF p_amount = 5000 THEN
    v_bonus_percentage := 30;
  ELSIF p_amount = 10000 THEN
    v_bonus_percentage := 30;
  ELSIF p_amount = 15000 THEN
    v_bonus_percentage := 40;
  END IF;

  -- Get wallet balance (FOR UPDATE already present in the latest version)
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  -- Check if user has enough balance
  IF v_wallet.balance < p_amount THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient balance. Required: ' || p_amount || ' PKR');
  END IF;

  -- Get investor email
  SELECT email INTO v_investor_email FROM profiles WHERE id = p_user_id;

  -- Deduct investment amount from wallet (NO direct bonus added)
  UPDATE wallets
  SET balance = balance - p_amount,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  -- Create investment record (bonus_amount is 0 since investor doesn't get bonus)
  INSERT INTO investments (user_id, amount, bonus_percentage, bonus_amount)
  VALUES (p_user_id, p_amount, v_bonus_percentage, 0)
  RETURNING id INTO v_investment_id;

  -- Create investment transaction
  INSERT INTO transactions (user_id, type, amount, description, reference_id)
  VALUES (p_user_id, 'purchase', -p_amount, 'Direct Investment: ' || p_amount || ' PKR', v_investment_id);

  -- ========== 2-LEVEL REFERRAL BONUSES (10% and 5%) - Only referrers get bonuses ==========
  -- Get Level 1 referrer
  SELECT referred_by INTO v_level1_referrer_id FROM profiles WHERE id = p_user_id;

  IF v_level1_referrer_id IS NOT NULL THEN
    v_level1_bonus := (p_amount * 10) / 100; -- 10% for level 1

    -- Add bonus to level 1 referrer's wallet
    UPDATE wallets
    SET balance = balance + v_level1_bonus,
        total_earned = total_earned + v_level1_bonus,
        updated_at = NOW()
    WHERE user_id = v_level1_referrer_id;

    -- Update referral record
    UPDATE referrals
    SET bonus_amount = COALESCE(bonus_amount, 0) + v_level1_bonus,
        is_paid = true
    WHERE referrer_id = v_level1_referrer_id AND referred_id = p_user_id;

    -- Create referral bonus transaction
    INSERT INTO transactions (user_id, type, amount, description, reference_id)
    VALUES (v_level1_referrer_id, 'referral_bonus', v_level1_bonus,
            'Level 1 bonus (10%) from ' || v_investor_email || ' (Investment)', p_user_id);

    -- Insert into referral_bonuses table
    INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
    VALUES (p_user_id, v_level1_referrer_id, 1, v_level1_bonus, 'investment', p_amount, v_investment_id);
  END IF;

  -- Level 2 referrer bonus (5%)
  IF v_level1_referrer_id IS NOT NULL THEN
    SELECT referred_by INTO v_level2_referrer_id FROM profiles WHERE id = v_level1_referrer_id;

    IF v_level2_referrer_id IS NOT NULL THEN
      v_level2_bonus := (p_amount * 5) / 100; -- 5% for level 2

      -- Add bonus to level 2 referrer's wallet
      UPDATE wallets
      SET balance = balance + v_level2_bonus,
          total_earned = total_earned + v_level2_bonus,
          updated_at = NOW()
      WHERE user_id = v_level2_referrer_id;

      -- Create level 2 referral bonus transaction
      INSERT INTO transactions (user_id, type, amount, description, reference_id)
      VALUES (v_level2_referrer_id, 'referral_bonus', v_level2_bonus,
              'Level 2 bonus (5%) from ' || v_investor_email || ' (Investment)', p_user_id);

      -- Insert into referral_bonuses table
      INSERT INTO referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
      VALUES (p_user_id, v_level2_referrer_id, 2, v_level2_bonus, 'investment', p_amount, v_investment_id);
    END IF;
  END IF;

  RETURN json_build_object(
    'success', true,
    'message', 'Investment completed successfully',
    'amount', p_amount,
    'investment_id', v_investment_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.make_direct_investment(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.make_direct_investment(uuid, integer) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. profiles column-level UPDATE privileges (C-03)
--    The RLS policy "Users can update own profile" (20251225105426) limits
--    WHICH ROW a user may update but not WHICH COLUMNS, so referred_by,
--    package_id, rank, team_count and referral_code were user-writable.
--    Verified in src: the only client UPDATE on profiles is
--    EditProfileDialog.tsx, which sets exactly full_name, phone, city.
--    (All other .from("profiles") calls are SELECTs; there is no avatar_url
--    column on profiles.) updated_at needs no grant: the existing
--    update_profiles_updated_at trigger (20251225105426) sets it on every
--    UPDATE. Money columns stay writable only by SECURITY DEFINER functions
--    (they run as the function owner, unaffected by these grants) and by
--    service_role. No explicit table GRANTs exist in migrations, but
--    Supabase default privileges may have granted UPDATE to anon/PUBLIC on
--    the live DB, so revoke from all three before granting the columns.
-- ----------------------------------------------------------------------------
REVOKE UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, phone, city) ON public.profiles TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. payment-proofs bucket: private again (C-04)
--    20260102054831 set the bucket public and added a world-readable SELECT
--    policy. Restore the owner/admin read model from 20251225174312 /
--    20260101152659. The INSERT owner policy ("Users can upload payment
--    proofs", own-folder check) is correct and is left untouched; the
--    upload-payment-proof edge function writes via service_role to
--    "<user_id>/..." paths, which stays compatible with the owner policy.
--    Admin UI already uses signed URLs (AdminDeposits.tsx), so making the
--    bucket private keeps admin viewing working through signed URLs.
-- ----------------------------------------------------------------------------
UPDATE storage.buckets SET public = false WHERE name = 'payment-proofs';

DROP POLICY IF EXISTS "Public can view payment proofs" ON storage.objects;
-- Drop every historical owner/admin SELECT policy name so the recreate
-- below is idempotent whichever generation is live.
DROP POLICY IF EXISTS "Users can view own payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Users can view their own payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow users to view own payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Admins can view all payment proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow admins to view all payment proofs" ON storage.objects;

-- Owner can view only their own folder ("<auth.uid()>/...").
CREATE POLICY "Users can view own payment proofs"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Admins can view all payment proofs (has_role pattern from 20251225174312).
CREATE POLICY "Admins can view all payment proofs"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'payment-proofs'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);

-- ----------------------------------------------------------------------------
-- 6. CHECK constraints (H-03, C-02 defense in depth)
--    Column names verified against schema migrations:
--      withdrawals.amount        (20251225105426)
--      deposit_requests.amount   (20251225174312)
--      wallets.balance           (20251225105426)
--      order_items.quantity      (20251226095720)
--      orders.total_amount       (20251226095720)
--    Postgres has no ADD CONSTRAINT IF NOT EXISTS, so each is guarded by a
--    pg_constraint lookup. NOTE: ADD CONSTRAINT validates existing rows --
--    if violating rows exist (e.g. a negative balance created through C-02)
--    the statement fails. Run the pre-check queries in the apply checklist
--    first and resolve any violating rows before applying.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'withdrawals_amount_positive'
      AND conrelid = 'public.withdrawals'::regclass
  ) THEN
    ALTER TABLE public.withdrawals
      ADD CONSTRAINT withdrawals_amount_positive CHECK (amount > 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'deposit_requests_amount_positive'
      AND conrelid = 'public.deposit_requests'::regclass
  ) THEN
    ALTER TABLE public.deposit_requests
      ADD CONSTRAINT deposit_requests_amount_positive CHECK (amount > 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'wallets_balance_nonnegative'
      AND conrelid = 'public.wallets'::regclass
  ) THEN
    ALTER TABLE public.wallets
      ADD CONSTRAINT wallets_balance_nonnegative CHECK (balance >= 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'order_items_quantity_positive'
      AND conrelid = 'public.order_items'::regclass
  ) THEN
    ALTER TABLE public.order_items
      ADD CONSTRAINT order_items_quantity_positive CHECK (quantity > 0);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_total_amount_nonnegative'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_total_amount_nonnegative CHECK (total_amount >= 0);
  END IF;
END $$;
