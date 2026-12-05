import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  corsHeaders,
  json,
  fetchSafepayTracker,
  mapTrackerState,
  extractTrackerState,
  extractAmountAndCurrency,
  type SafepayDbStatus,
} from "../_shared/safepay.ts";

// Return-page verification (UX fallback). The authoritative path is
// safepay-webhook; this function exists so the customer sees an
// immediate result after the hosted checkout redirects back.
//
// Hardening vs the original version:
// - the tracker must belong to the calling user (owner scoping);
// - the tracker state is re-fetched from Safepay server-side and the
//   amount / currency / merchant order id are checked against our
//   safepay_transactions row before anything is credited;
// - product orders are marked paid via mark_safepay_order_paid,
//   wallet top-ups via credit_safepay_payment, and post-payment
//   states (refunded / disputed / voided) reverse the credit/order.

const REVERSAL_STATUSES: SafepayDbStatus[] = [
  "refunded",
  "partially_refunded",
  "disputed",
  "voided",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);

    const { tracker } = await req.json();
    if (!tracker || typeof tracker !== "string") {
      return json({ error: "tracker required" }, 400);
    }

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Owner scoping: a user may only verify their own trackers.
    const { data: tx, error: txError } = await service
      .from("safepay_transactions")
      .select("id, user_id, tracker, order_id, merchant_order_id, amount_pkr, state, purpose")
      .eq("tracker", tracker)
      .maybeSingle();
    if (txError) {
      console.error("safepay_transactions lookup error:", txError);
      return json({ error: "Could not verify payment" }, 500);
    }
    if (!tx) return json({ error: "Payment reference not found" }, 404);
    if (tx.user_id !== user.id) return json({ error: "Unauthorized" }, 403);

    const purpose = tx.purpose === "wallet_topup" ? "wallet_topup" : "product_order";

    // Server-side truth from Safepay.
    const data = await fetchSafepayTracker(tracker);
    const state = extractTrackerState(data);
    const dbStatus = mapTrackerState(state);

    // Amount / currency / order integrity: credit only from our DB row,
    // and only when Safepay's figures agree with it.
    const { amountPaisa, currency, merchantOrderId } = extractAmountAndCurrency(data);
    if (amountPaisa !== null && amountPaisa !== tx.amount_pkr * 100) {
      console.error(
        "Safepay amount mismatch:",
        { tracker, expectedPaisa: tx.amount_pkr * 100, gotPaisa: amountPaisa },
      );
      return json({ error: "Payment amount mismatch. Please contact support.", status: "pending", purpose }, 409);
    }
    if (currency !== null && currency !== "PKR") {
      console.error("Safepay currency mismatch:", { tracker, currency });
      return json({ error: "Payment currency mismatch. Please contact support.", status: "pending", purpose }, 409);
    }
    if (merchantOrderId !== null && merchantOrderId !== tx.merchant_order_id) {
      console.error("Safepay order mismatch:", { tracker, expected: tx.merchant_order_id, got: merchantOrderId });
      return json({ error: "Payment reference mismatch. Please contact support.", status: "pending", purpose }, 409);
    }

    let result: unknown = null;
    // Reversals first, matching the webhook: a refunded order payment must
    // reverse benefits rather than re-mark the order paid.
    if (REVERSAL_STATUSES.includes(dbStatus)) {
      const { data: reverseResult, error: reverseErr } = await service.rpc("reverse_safepay_payment", {
        p_tracker: tracker,
        p_status: dbStatus,
        p_raw: data,
      });
      if (reverseErr) console.error("reverse_safepay_payment error:", reverseErr);
      result = reverseResult;
    } else if (purpose === "product_order") {
      const { data: markResult, error: markErr } = await service.rpc("mark_safepay_order_paid", {
        p_tracker: tracker,
        p_status: dbStatus,
        p_raw: data,
      });
      if (markErr) console.error("mark_safepay_order_paid error:", markErr);
      result = markResult;
    } else {
      const { data: creditResult, error: creditErr } = await service.rpc("credit_safepay_payment", {
        p_tracker: tracker,
        p_status: dbStatus,
        p_raw: data,
      });
      if (creditErr) console.error("credit_safepay_payment error:", creditErr);
      result = creditResult;
    }

    return json({
      state,
      status: dbStatus,
      purpose,
      order_id: tx.order_id ?? tx.merchant_order_id,
      credited: result,
    });
  } catch (err) {
    console.error("safepay-verify error:", err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});
