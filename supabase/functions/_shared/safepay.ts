// Shared Safepay helpers for MountainDweller edge functions.
//
// Secrets are read from Supabase function secrets by NAME only
// (SAFEPAY_PUBLIC_KEY, SAFEPAY_SECRET_KEY, SAFEPAY_ENV,
// SAFEPAY_WEBHOOK_SECRET). Never hardcode secret values here.
//
// SAFEPAY_ENV defaults to "sandbox" (fail-safe): production payments
// require SAFEPAY_ENV=production plus production keys in secrets.

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export const SAFEPAY_ENV = (Deno.env.get("SAFEPAY_ENV") || "sandbox").toLowerCase();

export const SAFEPAY_HOST =
  SAFEPAY_ENV === "production"
    ? "https://api.getsafepay.com"
    : "https://sandbox.api.getsafepay.com";

function publicKey(): string {
  return Deno.env.get("SAFEPAY_PUBLIC_KEY")!;
}

function secretKey(): string {
  return Deno.env.get("SAFEPAY_SECRET_KEY")!;
}

export interface SafepaySession {
  tracker: string;
  raw: unknown;
}

/**
 * Create a Safepay payment session for `amountPkr` (whole rupees).
 * Amounts are always computed server-side by callers from database
 * prices; this helper never trusts a client-sent total.
 */
export async function createSafepaySession(opts: {
  amountPkr: number;
  merchantOrderId: string;
  metadata: Record<string, string>;
}): Promise<SafepaySession> {
  const sessionRes = await fetch(`${SAFEPAY_HOST}/order/payments/v3/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secretKey()}`,
    },
    body: JSON.stringify({
      merchant_api_key: publicKey(),
      intent: "CYBERSOURCE",
      mode: "payment",
      entry_mode: "raw",
      currency: "PKR",
      amount: Math.round(opts.amountPkr * 100), // paisa
      metadata: { order_id: opts.merchantOrderId, ...opts.metadata },
      include_fees: false,
    }),
  });

  const sessionText = await sessionRes.text();
  if (!sessionRes.ok) {
    console.error("Safepay session error:", sessionRes.status, sessionText);
    throw new Error("Failed to create payment session");
  }
  const sessionData = JSON.parse(sessionText);
  const tracker = sessionData?.data?.tracker?.token;
  if (!tracker || typeof tracker !== "string") {
    throw new Error("No tracker returned by Safepay");
  }
  return { tracker, raw: sessionData };
}

export async function createSafepayPassportToken(): Promise<string> {
  const passRes = await fetch(`${SAFEPAY_HOST}/client/passport/v1/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secretKey()}`,
    },
    body: JSON.stringify({}),
  });
  const passText = await passRes.text();
  if (!passRes.ok) {
    console.error("Safepay passport error:", passRes.status, passText);
    throw new Error("Failed to create auth token");
  }
  const passData = JSON.parse(passText);
  const tbt = passData?.data;
  if (!tbt || typeof tbt !== "string") throw new Error("No auth token returned by Safepay");
  return tbt;
}

export function buildHostedCheckoutUrl(opts: {
  tbt: string;
  tracker: string;
  redirectUrl: string;
}): string {
  const params = new URLSearchParams({
    tbt: opts.tbt,
    tracker: opts.tracker,
    env: SAFEPAY_ENV,
    source: "hosted",
    redirect_url: opts.redirectUrl || "",
    cancel_url: opts.redirectUrl || "",
  });
  return `${SAFEPAY_HOST}/embedded/?${params.toString()}`;
}

/** Fetch a tracker from Safepay's reporter API (server-side truth). */
export async function fetchSafepayTracker(tracker: string): Promise<Record<string, unknown>> {
  const res = await fetch(
    `${SAFEPAY_HOST}/reporter/api/v1/payments/${encodeURIComponent(tracker)}`,
    { headers: { Authorization: secretKey() } },
  );
  const text = await res.text();
  if (!res.ok) {
    console.error("Safepay fetch tracker error:", res.status, text);
    throw new Error("Failed to fetch tracker from Safepay");
  }
  return JSON.parse(text) as Record<string, unknown>;
}

export type SafepayDbStatus =
  | "paid"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded"
  | "disputed"
  | "voided"
  | "pending";

/**
 * Map a Safepay tracker state to our DB status.
 * Per Safepay docs, TRACKER_ENDED is the sole paid/captured state.
 * TRACKER_AUTHORIZED only reserves funds and must never be treated
 * as paid. Post-payment states (REFUNDED, DISPUTED, VOIDED, ...)
 * are followed so credits/orders can be reversed.
 */
export function mapTrackerState(state: string | undefined): SafepayDbStatus {
  if (!state) return "pending";
  const s = state.toUpperCase();
  if (s === "TRACKER_ENDED") return "paid";
  if (s.includes("PARTIAL_REFUND")) return "partially_refunded";
  if (s.includes("REFUND")) return "refunded";
  if (s.includes("DISPUT")) return "disputed";
  if (s.includes("VOID") || s.includes("REVERSED")) return "voided";
  if (s.includes("CANCEL")) return "cancelled";
  if (s.includes("EXPIRED") || s.includes("FAIL")) return "failed";
  return "pending";
}

/** Defensively extract tracker state from a reporter-API payload. */
export function extractTrackerState(payload: Record<string, unknown>): string | undefined {
  const data = payload?.data as Record<string, unknown> | undefined;
  const tracker = data?.tracker as Record<string, unknown> | undefined;
  const state = tracker?.state;
  return typeof state === "string" ? state : undefined;
}

/**
 * Defensively extract the paid amount (paisa) and currency from a
 * reporter payload. Returns nulls when the fields are absent so
 * callers can skip the amount check rather than guess.
 */
export function extractAmountAndCurrency(payload: Record<string, unknown>): {
  amountPaisa: number | null;
  currency: string | null;
  merchantOrderId: string | null;
} {
  const data = (payload?.data ?? {}) as Record<string, unknown>;
  const tracker = (data?.tracker ?? {}) as Record<string, unknown>;
  const payment = (data?.payment ?? {}) as Record<string, unknown>;
  const metadata = (tracker?.metadata ?? data?.metadata ?? {}) as Record<string, unknown>;

  const amountCandidates = [tracker?.amount, data?.amount, payment?.amount, tracker?.amount_paisa];
  let amountPaisa: number | null = null;
  for (const c of amountCandidates) {
    const n = typeof c === "string" ? Number(c) : typeof c === "number" ? c : NaN;
    if (Number.isFinite(n) && n > 0) {
      amountPaisa = Math.round(n);
      break;
    }
  }

  const currencyCandidates = [tracker?.currency, data?.currency, payment?.currency];
  let currency: string | null = null;
  for (const c of currencyCandidates) {
    if (typeof c === "string" && c.length > 0) {
      currency = c.toUpperCase();
      break;
    }
  }

  const orderId = metadata?.order_id;
  return {
    amountPaisa,
    currency,
    merchantOrderId: typeof orderId === "string" ? orderId : null,
  };
}
