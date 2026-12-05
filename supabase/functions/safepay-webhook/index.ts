import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  fetchSafepayTracker,
  mapTrackerState,
  extractTrackerState,
  extractAmountAndCurrency,
  type SafepayDbStatus,
} from "../_shared/safepay.ts";

// Safepay webhook receiver (authoritative payment confirmation).
//
// Security model (per Safepay docs, see payment-gateway-readiness.md):
// - The endpoint is registered in the Safepay dashboard
//   (Developers -> Endpoints). Each endpoint has a shared secret,
//   stored here as the SAFEPAY_WEBHOOK_SECRET function secret.
//   Sandbox and live secrets differ — never mix them.
// - Every delivery is signed with HMAC-SHA512 over the RAW request
//   body; the digest arrives in the X-SFPY-SIGNATURE header. We
//   verify it with a constant-time comparison BEFORE parsing JSON
//   or touching the database. Invalid signature -> 401, no writes.
// - Idempotency: the Safepay event id is recorded in
//   safepay_webhook_events (unique). Retried deliveries return 200
//   without re-processing; the credit/mark-paid RPCs are also
//   idempotent via their credited / payment_status flags.
// - The payload is never trusted for amounts: after signature
//   verification we re-fetch the tracker from Safepay's reporter API
//   and check amount/currency/merchant order id against our
//   safepay_transactions row before crediting or marking paid.
// - Post-payment transitions (refunded / disputed / voided) reverse
//   wallet credits and order bonuses via the reversal RPCs.
//
// verify_jwt is false for this function (Safepay sends no Supabase
// JWT); the HMAC signature is the authentication.

const REVERSAL_STATUSES: SafepayDbStatus[] = [
  "refunded",
  "partially_refunded",
  "disputed",
  "voided",
];

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

async function verifySignature(rawBody: string, signatureHeader: string | null): Promise<boolean> {
  const secret = Deno.env.get("SAFEPAY_WEBHOOK_SECRET");
  if (!secret) {
    console.error("SAFEPAY_WEBHOOK_SECRET is not configured");
    return false;
  }
  if (!signatureHeader) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const bytes = new Uint8Array(digest);

  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const provided = signatureHeader.trim().toLowerCase().replace(/^sha512=/, "");
  if (timingSafeEqual(provided, hex)) return true;

  // Some Safepay endpoint configurations deliver the digest base64
  // encoded; accept that encoding of the same HMAC as a fallback.
  const base64 = btoa(String.fromCharCode(...bytes));
  return timingSafeEqual(signatureHeader.trim(), base64);
}

function pickString(...values: unknown[]): string | null {
  for (const v of values) {
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const rawBody = await req.text();
  const signature =
    req.headers.get("x-sfpy-signature") || req.headers.get("X-SFPY-SIGNATURE");

  const valid = await verifySignature(rawBody, signature);
  if (!valid) {
    console.error("Safepay webhook signature verification failed");
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const data = (payload?.data ?? {}) as Record<string, unknown>;
  const trackerObj = (data?.tracker ?? payload?.tracker ?? {}) as Record<string, unknown>;

  const eventType = pickString(payload?.type, payload?.event, data?.type, data?.event);
  const tracker = pickString(
    trackerObj?.token,
    data?.tracker_token,
    payload?.tracker_token,
    typeof payload?.tracker === "string" ? payload.tracker : null,
  );
  const eventId = pickString(payload?.id, data?.id, payload?.event_id, data?.event_id) ??
    (tracker && eventType ? `${eventType}:${tracker}` : null);

  if (!tracker) {
    // Signed but unrecognisable payload: acknowledge so Safepay does
    // not retry forever, and log for manual review.
    console.error("Safepay webhook without tracker:", eventType);
    return new Response("ok", { status: 200 });
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Idempotency gate: first delivery wins, retries stop here.
  if (eventId) {
    const { error: eventError } = await service.from("safepay_webhook_events").insert({
      event_id: eventId,
      tracker,
      event_type: eventType,
      payload,
    });
    if (eventError) {
      // Unique-violation => already processed. Any other error: still
      // proceed, because the RPCs below are idempotent on their own.
      if (eventError.code === "23505") {
        return new Response("ok (duplicate)", { status: 200 });
      }
      console.error("safepay_webhook_events insert error:", eventError);
    }
  }

  try {
    const { data: tx, error: txError } = await service
      .from("safepay_transactions")
      .select("id, user_id, tracker, order_id, merchant_order_id, amount_pkr, state, purpose")
      .eq("tracker", tracker)
      .maybeSingle();
    if (txError) throw txError;
    if (!tx) {
      console.error("Safepay webhook for unknown tracker:", tracker);
      return new Response("ok (unknown tracker)", { status: 200 });
    }

    // Authoritative state + amount check from Safepay, not the payload.
    const trackerData = await fetchSafepayTracker(tracker);
    const state = extractTrackerState(trackerData);
    const dbStatus = mapTrackerState(state);

    const { amountPaisa, currency, merchantOrderId } = extractAmountAndCurrency(trackerData);
    if (amountPaisa !== null && amountPaisa !== tx.amount_pkr * 100) {
      console.error("Safepay webhook amount mismatch:", {
        tracker,
        expectedPaisa: tx.amount_pkr * 100,
        gotPaisa: amountPaisa,
      });
      return new Response("ok (amount mismatch, held for review)", { status: 200 });
    }
    if (currency !== null && currency !== "PKR") {
      console.error("Safepay webhook currency mismatch:", { tracker, currency });
      return new Response("ok (currency mismatch, held for review)", { status: 200 });
    }
    if (merchantOrderId !== null && merchantOrderId !== tx.merchant_order_id) {
      console.error("Safepay webhook order mismatch:", {
        tracker,
        expected: tx.merchant_order_id,
        got: merchantOrderId,
      });
      return new Response("ok (order mismatch, held for review)", { status: 200 });
    }

    const purpose = tx.purpose === "wallet_topup" ? "wallet_topup" : "order";

    // Reversals first: a refunded/disputed order payment must reverse
    // benefits, never re-mark the order paid.
    if (REVERSAL_STATUSES.includes(dbStatus)) {
      const { error } = await service.rpc("reverse_safepay_payment", {
        p_tracker: tracker,
        p_status: dbStatus,
        p_raw: trackerData,
      });
      if (error) throw error;
    } else if (purpose === "order") {
      const { error } = await service.rpc("mark_safepay_order_paid", {
        p_tracker: tracker,
        p_status: dbStatus,
        p_raw: trackerData,
      });
      if (error) throw error;
    } else {
      const { error } = await service.rpc("credit_safepay_payment", {
        p_tracker: tracker,
        p_status: dbStatus,
        p_raw: trackerData,
      });
      if (error) throw error;
    }

    if (eventId) {
      await service
        .from("safepay_webhook_events")
        .update({ processed_at: new Date().toISOString() })
        .eq("event_id", eventId);
    }

    return new Response("ok", { status: 200 });
  } catch (err) {
    // Non-200 makes Safepay retry; idempotency above makes retries safe.
    console.error("safepay-webhook processing error:", err);
    return new Response("Processing error", { status: 500 });
  }
});
