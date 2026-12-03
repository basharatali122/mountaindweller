-- ============================================================================
-- Safepay direct product checkout + webhook support (gateway readiness G3/G4)
-- Date: 2026-12-03
--
-- DO NOT APPLY BLINDLY. Before applying:
--   1. Diff live Supabase definitions (orders, safepay_transactions,
--      credit_safepay_payment) against the repo migrations.
--   2. Apply AFTER 20261203193000_security_batch_a.sql (this file's
--      timestamp orders it after Batch A).
--   3. Run the hostile-input tests in audit/batch-a-apply-checklist.md
--      plus the sandbox checkout tests in audit/gateway-fixes-report.md.
--
-- What this adds:
--   * orders: payment_method / payment_status / safepay_tracker / paid_at /
--     bonus_credited. Existing wallet orders are backfilled as paid.
--   * safepay_transactions: purpose ('wallet_topup' | 'product_order'),
--     order_uuid link, reversed flag for refund/chargeback handling.
--   * safepay_webhook_events: idempotency ledger for webhook deliveries.
--   * create_pending_product_order: server-priced pending order creation
--     for direct Safepay checkout (authenticated, own orders only).
--   * mark_safepay_order_paid: service-role-only order payment state
--     machine + one-time 500 PKR product referral bonus (parity with
--     purchase_products) and bonus reversal on refunds.
--   * reverse_safepay_payment: service-role-only wallet credit reversal
--     for refunded / disputed / voided wallet top-ups.
--   * credit_safepay_payment: replaced with a purpose-guarded version
--     (product-order trackers can no longer credit wallets by mistake).
-- ============================================================================

-- New transaction type for refund reversals (used only inside function
-- bodies below, which resolve enum values at runtime).
ALTER TYPE public.transaction_type ADD VALUE IF NOT EXISTS 'refund';

-- ----------------------------------------------------------------------------
-- 1. orders payment columns
-- ----------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT,
  ADD COLUMN IF NOT EXISTS safepay_tracker TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bonus_credited BOOLEAN NOT NULL DEFAULT false;

-- Every pre-existing order was paid from wallet balance at creation time
-- (purchase_products deducts before inserting), and its referral bonus
-- was already handled inside purchase_products.
UPDATE public.orders
SET payment_method = 'wallet',
    payment_status = 'paid',
    paid_at = created_at,
    bonus_credited = true
WHERE payment_method IS NULL;

ALTER TABLE public.orders
  ALTER COLUMN payment_status SET DEFAULT 'unpaid',
  ALTER COLUMN payment_status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_status_check') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_status_check
      CHECK (payment_status IN ('unpaid', 'paid', 'failed', 'refunded', 'partially_refunded', 'disputed', 'voided'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_method_check') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_method_check
      CHECK (payment_method IS NULL OR payment_method IN ('wallet', 'safepay', 'bank_transfer'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS orders_safepay_tracker_idx ON public.orders (safepay_tracker);
CREATE INDEX IF NOT EXISTS orders_payment_status_idx ON public.orders (payment_status);

-- ----------------------------------------------------------------------------
-- 2. safepay_transactions purpose + order link + reversal flag
-- ----------------------------------------------------------------------------
ALTER TABLE public.safepay_transactions
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'wallet_topup',
  ADD COLUMN IF NOT EXISTS order_uuid UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reversed BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'safepay_transactions_purpose_check') THEN
    ALTER TABLE public.safepay_transactions
      ADD CONSTRAINT safepay_transactions_purpose_check
      CHECK (purpose IN ('wallet_topup', 'product_order'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS safepay_transactions_order_uuid_idx ON public.safepay_transactions (order_uuid);

-- ----------------------------------------------------------------------------
-- 3. Webhook idempotency ledger (service-role only)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.safepay_webhook_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  tracker TEXT,
  event_type TEXT,
  payload JSONB,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.safepay_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.safepay_webhook_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.safepay_webhook_events TO service_role;

-- ----------------------------------------------------------------------------
-- 4. create_pending_product_order — server-priced pending order for direct
--    Safepay checkout. Prices, names and totals come from the products
--    table only; quantities are validated 1..100 (same rules as Batch A).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_pending_product_order(
  p_items jsonb,
  p_delivery_address text,
  p_delivery_phone text,
  p_delivery_city text,
  p_delivery_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_total_amount integer := 0;
  v_order_id uuid;
  v_item jsonb;
  v_product products%ROWTYPE;
  v_item_id uuid;
  v_quantity integer;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 50 THEN
    RETURN json_build_object('success', false, 'error', 'Cart is empty or too large');
  END IF;

  IF COALESCE(trim(p_delivery_address), '') = '' OR COALESCE(trim(p_delivery_phone), '') = ''
     OR COALESCE(trim(p_delivery_city), '') = '' THEN
    RETURN json_build_object('success', false, 'error', 'Delivery address, phone and city are required');
  END IF;

  -- Validate items and compute the total from database prices.
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    BEGIN
      v_item_id := (v_item->>'product_id')::uuid;
      v_quantity := (v_item->>'quantity')::integer;
    EXCEPTION WHEN others THEN
      RETURN json_build_object('success', false, 'error', 'Invalid cart item');
    END;

    IF v_quantity IS NULL OR v_quantity < 1 OR v_quantity > 100 THEN
      RETURN json_build_object('success', false, 'error', 'Invalid quantity. Must be between 1 and 100');
    END IF;

    SELECT * INTO v_product FROM products WHERE id = v_item_id AND is_active = true;
    IF NOT FOUND THEN
      RETURN json_build_object('success', false, 'error', 'Product not found or inactive');
    END IF;
    IF v_product.price IS NULL OR v_product.price <= 0 THEN
      RETURN json_build_object('success', false, 'error', 'Product has no valid price: ' || v_product.name);
    END IF;

    v_total_amount := v_total_amount + (v_product.price * v_quantity);
  END LOOP;

  IF v_total_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid order total');
  END IF;

  INSERT INTO orders (
    user_id, total_amount, status, payment_method, payment_status,
    delivery_address, delivery_phone, delivery_city, delivery_notes
  )
  VALUES (
    v_user_id, v_total_amount, 'pending', 'safepay', 'unpaid',
    trim(p_delivery_address), trim(p_delivery_phone), trim(p_delivery_city),
    NULLIF(trim(COALESCE(p_delivery_notes, '')), '')
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    SELECT * INTO v_product FROM products WHERE id = v_item_id;

    INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, total_price)
    VALUES (v_order_id, v_product.id, v_product.name, v_quantity, v_product.price, v_product.price * v_quantity);
  END LOOP;

  RETURN json_build_object(
    'success', true,
    'order_id', v_order_id,
    'total_amount', v_total_amount
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_pending_product_order(jsonb, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_pending_product_order(jsonb, text, text, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. mark_safepay_order_paid — service-role-only payment state machine for
--    direct product orders. Called by safepay-webhook (authoritative) and
--    safepay-verify (return-page fallback) AFTER the tracker state and
--    amount have been re-checked with Safepay.
--
--    paid:        unpaid/failed -> paid (+ one-time 500 PKR product
--                 referral bonus, parity with purchase_products)
--    refunded / disputed / voided: payment_status updated, bonus reversed
--    partially_refunded: status recorded, bonus left for manual review
--    failed / cancelled: unpaid -> failed
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_safepay_order_paid(
  p_tracker text,
  p_status text,
  p_raw jsonb DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_tx public.safepay_transactions%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_referrer_wallet public.wallets%ROWTYPE;
  v_bonus integer := 500;
  v_deduct integer;
BEGIN
  SELECT * INTO v_tx FROM public.safepay_transactions
  WHERE tracker = p_tracker FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Transaction not found');
  END IF;

  IF v_tx.purpose <> 'product_order' OR v_tx.order_uuid IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not a product order transaction');
  END IF;

  UPDATE public.safepay_transactions
  SET status = p_status,
      raw = COALESCE(p_raw, raw),
      updated_at = now()
  WHERE id = v_tx.id;

  SELECT * INTO v_order FROM public.orders WHERE id = v_tx.order_uuid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Order not found');
  END IF;

  IF p_status = 'paid' THEN
    IF v_order.payment_status = 'paid' THEN
      RETURN json_build_object('success', true, 'already', true, 'status', 'paid', 'order_id', v_order.id);
    END IF;
    IF v_order.payment_status NOT IN ('unpaid', 'failed') THEN
      RETURN json_build_object('success', false, 'error', 'Order is not payable in state ' || v_order.payment_status);
    END IF;

    UPDATE public.orders
    SET payment_status = 'paid',
        payment_method = 'safepay',
        safepay_tracker = p_tracker,
        paid_at = now()
    WHERE id = v_order.id;

    -- One-time product referral bonus (same 500 PKR rule as
    -- purchase_products: real product purchase, positive total).
    IF NOT v_order.bonus_credited AND v_order.total_amount > 0 THEN
      SELECT * INTO v_profile FROM public.profiles WHERE id = v_order.user_id;

      IF v_profile.referred_by IS NOT NULL THEN
        UPDATE public.wallets
        SET balance = balance + v_bonus,
            total_earned = total_earned + v_bonus,
            updated_at = now()
        WHERE user_id = v_profile.referred_by;

        INSERT INTO public.transactions (user_id, type, amount, reference_id, description)
        VALUES (v_profile.referred_by, 'referral_bonus', v_bonus, v_order.user_id,
                'Order purchase bonus from ' || COALESCE(v_profile.email, 'customer'));

        INSERT INTO public.referral_bonuses (user_id, referrer_id, level, bonus_amount, source_type, source_amount, source_id)
        VALUES (v_order.user_id, v_profile.referred_by, 1, v_bonus, 'product', v_order.total_amount, v_order.id);
      END IF;

      UPDATE public.orders SET bonus_credited = true WHERE id = v_order.id;
    END IF;

    RETURN json_build_object('success', true, 'status', 'paid', 'order_id', v_order.id);
  END IF;

  IF p_status IN ('refunded', 'disputed', 'voided') THEN
    UPDATE public.orders
    SET payment_status = p_status
    WHERE id = v_order.id;

    -- Reverse the product referral bonus if it was credited. If the
    -- referrer has already withdrawn part of it, deduct what is
    -- available and leave the shortfall visible in the ledger
    -- description for admin follow-up (balance >= 0 checks must not
    -- block the refund record itself).
    IF v_order.bonus_credited THEN
      SELECT * INTO v_profile FROM public.profiles WHERE id = v_order.user_id;

      IF v_profile.referred_by IS NOT NULL THEN
        SELECT * INTO v_referrer_wallet FROM public.wallets
        WHERE user_id = v_profile.referred_by FOR UPDATE;

        IF FOUND THEN
          v_deduct := LEAST(v_referrer_wallet.balance, v_bonus);
          UPDATE public.wallets
          SET balance = balance - v_deduct,
              total_earned = GREATEST(total_earned - v_bonus, 0),
              updated_at = now()
          WHERE user_id = v_profile.referred_by;

          INSERT INTO public.transactions (user_id, type, amount, reference_id, description)
          VALUES (v_profile.referred_by, 'referral_bonus', -v_deduct, v_order.user_id,
                  'Order bonus reversal (' || p_status || ') for order ' || v_order.id::text ||
                  CASE WHEN v_deduct < v_bonus THEN ' — partial, shortfall ' || (v_bonus - v_deduct)::text || ' PKR needs admin follow-up' ELSE '' END);
        END IF;
      END IF;

      UPDATE public.orders SET bonus_credited = false WHERE id = v_order.id;
    END IF;

    RETURN json_build_object('success', true, 'status', p_status, 'order_id', v_order.id);
  END IF;

  IF p_status = 'partially_refunded' THEN
    UPDATE public.orders SET payment_status = 'partially_refunded' WHERE id = v_order.id;
    RETURN json_build_object('success', true, 'status', p_status, 'order_id', v_order.id,
                             'note', 'Partial refund recorded; bonus reversal needs manual review');
  END IF;

  IF p_status IN ('failed', 'cancelled') THEN
    IF v_order.payment_status = 'unpaid' THEN
      UPDATE public.orders SET payment_status = 'failed' WHERE id = v_order.id;
    END IF;
    RETURN json_build_object('success', true, 'status', p_status, 'order_id', v_order.id);
  END IF;

  RETURN json_build_object('success', true, 'status', p_status, 'order_id', v_order.id);
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_safepay_order_paid(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_safepay_order_paid(text, text, jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 6. reverse_safepay_payment — wallet top-up reversal for refunded /
--    disputed / voided trackers. Partial refunds are recorded for
--    manual review instead of auto-reversing an unknown amount.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reverse_safepay_payment(
  p_tracker text,
  p_status text,
  p_raw jsonb DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_tx public.safepay_transactions%ROWTYPE;
  v_wallet public.wallets%ROWTYPE;
  v_deduct integer;
BEGIN
  SELECT * INTO v_tx FROM public.safepay_transactions
  WHERE tracker = p_tracker FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Transaction not found');
  END IF;

  IF v_tx.purpose = 'product_order' THEN
    RETURN json_build_object('success', false, 'error', 'Use mark_safepay_order_paid for product orders');
  END IF;

  UPDATE public.safepay_transactions
  SET status = p_status,
      raw = COALESCE(p_raw, raw),
      updated_at = now()
  WHERE id = v_tx.id;

  IF p_status = 'partially_refunded' THEN
    RETURN json_build_object('success', true, 'reversed', false, 'status', p_status,
                             'note', 'Partial refund recorded; reversal needs manual review');
  END IF;

  IF p_status NOT IN ('refunded', 'disputed', 'voided') THEN
    RETURN json_build_object('success', true, 'reversed', false, 'status', p_status);
  END IF;

  IF NOT v_tx.credited OR v_tx.reversed THEN
    RETURN json_build_object('success', true, 'reversed', false, 'status', p_status);
  END IF;

  SELECT * INTO v_wallet FROM public.wallets WHERE user_id = v_tx.user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  v_deduct := LEAST(v_wallet.balance, v_tx.amount);
  UPDATE public.wallets
  SET balance = balance - v_deduct, updated_at = now()
  WHERE user_id = v_tx.user_id;

  INSERT INTO public.transactions (user_id, type, amount, description)
  VALUES (v_tx.user_id, 'refund', -v_deduct,
          'SafePay refund reversal (' || p_tracker || ')' ||
          CASE WHEN v_deduct < v_tx.amount THEN ' — partial, shortfall ' || (v_tx.amount - v_deduct)::text || ' PKR needs admin follow-up' ELSE '' END);

  UPDATE public.safepay_transactions
  SET reversed = true, credited = false, updated_at = now()
  WHERE id = v_tx.id;

  RETURN json_build_object('success', true, 'reversed', true, 'amount', v_deduct, 'status', p_status);
END;
$function$;

REVOKE ALL ON FUNCTION public.reverse_safepay_payment(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_safepay_payment(text, text, jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 7. credit_safepay_payment — same as 20260727100800 with two guards:
--    product-order trackers are refused (they must go through
--    mark_safepay_order_paid), and a re-credit after a reversal clears
--    the reversed flag.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.credit_safepay_payment(
  p_tracker TEXT,
  p_status TEXT,
  p_raw JSONB DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_tx public.safepay_transactions%ROWTYPE;
  v_new_balance INTEGER;
BEGIN
  SELECT * INTO v_tx FROM public.safepay_transactions
  WHERE tracker = p_tracker FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Transaction not found');
  END IF;

  IF v_tx.purpose = 'product_order' THEN
    RETURN json_build_object('success', false, 'error', 'Use mark_safepay_order_paid for product orders');
  END IF;

  UPDATE public.safepay_transactions
  SET status = p_status,
      raw = COALESCE(p_raw, raw),
      updated_at = now()
  WHERE id = v_tx.id;

  IF p_status <> 'paid' THEN
    RETURN json_build_object('success', true, 'credited', false, 'status', p_status);
  END IF;

  IF v_tx.credited THEN
    RETURN json_build_object('success', true, 'credited', true, 'already', true);
  END IF;

  UPDATE public.wallets
  SET balance = balance + v_tx.amount, updated_at = now()
  WHERE user_id = v_tx.user_id
  RETURNING balance INTO v_new_balance;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  INSERT INTO public.transactions (user_id, type, amount, description)
  VALUES (v_tx.user_id, 'deposit', v_tx.amount, 'SafePay online deposit (' || v_tx.tracker || ')');

  UPDATE public.safepay_transactions
  SET credited = true, reversed = false, updated_at = now()
  WHERE id = v_tx.id;

  RETURN json_build_object('success', true, 'credited', true, 'amount', v_tx.amount, 'new_balance', v_new_balance);
END;
$function$;

REVOKE ALL ON FUNCTION public.credit_safepay_payment(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_safepay_payment(TEXT, TEXT, JSONB) TO service_role;
