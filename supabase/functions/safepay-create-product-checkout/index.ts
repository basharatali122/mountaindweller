import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  corsHeaders,
  json,
  createSafepaySession,
  createSafepayPassportToken,
  buildHostedCheckoutUrl,
} from "../_shared/safepay.ts";

// Direct Safepay checkout for product orders (gateway-readiness G3).
//
// Flow: authenticated customer -> create_pending_product_order RPC
// (prices and quantities validated server-side from the database,
// order + items inserted with payment_status='unpaid') -> Safepay
// session -> hosted checkout URL. The order is marked paid ONLY by
// safepay-webhook (authoritative) or safepay-verify (return-page
// fallback), both of which re-check the tracker state and amount
// with Safepay before calling mark_safepay_order_paid.
//
// Requires migration 20261203200000_safepay_direct_checkout.sql
// (orders payment columns + create_pending_product_order RPC).

interface CartItemInput {
  product_id?: unknown;
  quantity?: unknown;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return json({ error: "Invalid request body" }, 400);

    const items = body.items as CartItemInput[] | undefined;
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return json({ error: "Cart is empty or too large" }, 400);
    }
    const cleanItems: { product_id: string; quantity: number }[] = [];
    for (const item of items) {
      const productId = typeof item?.product_id === "string" ? item.product_id : "";
      const quantity = Number(item?.quantity);
      if (!UUID_RE.test(productId)) return json({ error: "Invalid product in cart" }, 400);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        return json({ error: "Invalid quantity. Must be between 1 and 100" }, 400);
      }
      cleanItems.push({ product_id: productId, quantity });
    }

    const address = typeof body.delivery_address === "string" ? body.delivery_address.trim() : "";
    const phone = typeof body.delivery_phone === "string" ? body.delivery_phone.trim() : "";
    const city = typeof body.delivery_city === "string" ? body.delivery_city.trim() : "";
    const notes = typeof body.delivery_notes === "string" ? body.delivery_notes.trim() : "";
    if (!address || address.length > 500) return json({ error: "Delivery address is required" }, 400);
    if (!phone || phone.length > 30) return json({ error: "Phone number is required" }, 400);
    if (!city || city.length > 100) return json({ error: "City is required" }, 400);
    if (notes.length > 1000) return json({ error: "Delivery notes are too long" }, 400);

    // Create the pending order. The RPC re-validates every product and
    // quantity against the database and computes the total from DB
    // prices, so a tampered client cannot change what is charged.
    const { data: orderResult, error: orderError } = await supabase.rpc(
      "create_pending_product_order",
      {
        p_items: cleanItems,
        p_delivery_address: address,
        p_delivery_phone: phone,
        p_delivery_city: city,
        p_delivery_notes: notes || null,
      },
    );
    if (orderError) {
      console.error("create_pending_product_order error:", orderError);
      return json({ error: "Could not create order" }, 500);
    }
    const order = orderResult as {
      success?: boolean;
      error?: string;
      order_id?: string;
      total_amount?: number;
    } | null;
    if (!order?.success || !order.order_id || !order.total_amount) {
      return json({ error: order?.error || "Could not create order" }, 400);
    }

    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const merchantOrderId = `MD-ORD-${order.order_id.slice(0, 8)}-${Date.now()}`;

    let tracker: string;
    let raw: unknown;
    try {
      const session = await createSafepaySession({
        amountPkr: order.total_amount,
        merchantOrderId,
        metadata: { user_id: user.id, purpose: "product_order", order_uuid: order.order_id },
      });
      tracker = session.tracker;
      raw = session.raw;
    } catch (sessionErr) {
      console.error("Safepay session failed for order", order.order_id, sessionErr);
      await service
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", order.order_id)
        .eq("payment_status", "pending");
      return json({ error: "Could not start online payment. Please try again." }, 502);
    }

    const tbt = await createSafepayPassportToken();

    const { error: insertError } = await service.from("safepay_transactions").insert({
      user_id: user.id,
      tracker,
      order_id: order.order_id,
      merchant_order_id: merchantOrderId,
      amount_pkr: order.total_amount,
      state: "pending",
      purpose: "product_order",
      raw,
    });
    if (insertError) {
      console.error("safepay_transactions insert error:", insertError);
      return json({ error: "Failed to record payment session" }, 500);
    }

    await service
      .from("orders")
      .update({ safepay_tracker: tracker })
      .eq("id", order.order_id);

    const redirectUrl = typeof body.redirect_url === "string" ? body.redirect_url : "";
    const url = buildHostedCheckoutUrl({ tbt, tracker, redirectUrl });
    return json({
      url,
      tracker,
      order_id: order.order_id,
      merchant_order_id: merchantOrderId,
      total_amount: order.total_amount,
      purpose: "product_order",
    });
  } catch (err) {
    console.error("safepay-create-product-checkout error:", err);
    return json({ error: String(err instanceof Error ? err.message : err) }, 500);
  }
});
