import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  corsHeaders,
  json,
  createSafepaySession,
  createSafepayPassportToken,
  buildHostedCheckoutUrl,
} from "../_shared/safepay.ts";

// Wallet top-up checkout. Product orders use
// safepay-create-product-checkout instead; both share the
// safepay_transactions ledger (purpose column distinguishes them).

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

    const { amount, redirect_url } = await req.json();
    const amt = Number(amount);
    if (!amt || amt < 100 || amt > 10_000_000) {
      return json({ error: "Amount must be between 100 and 10,000,000 PKR" }, 400);
    }

    const orderId = `MD-${user.id.slice(0, 8)}-${Date.now()}`;

    const { tracker, raw } = await createSafepaySession({
      amountPkr: amt,
      merchantOrderId: orderId,
      metadata: { user_id: user.id, purpose: "wallet_topup" },
    });
    const tbt = await createSafepayPassportToken();

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { error: insertError } = await service.from("safepay_transactions").insert({
      user_id: user.id,
      tracker,
      merchant_order_id: orderId,
      amount_pkr: amt,
      state: "pending",
      purpose: "wallet_topup",
      raw,
    });
    if (insertError) {
      console.error("safepay_transactions insert error:", insertError);
      return json({ error: "Failed to record payment session" }, 500);
    }

    const url = buildHostedCheckoutUrl({ tbt, tracker, redirectUrl: redirect_url || "" });
    return json({ url, tracker, order_id: orderId, purpose: "wallet_topup" });
  } catch (err) {
    console.error("safepay-create-checkout error:", err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});
