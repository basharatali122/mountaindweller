import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { CheckCircle2, XCircle, Loader2, ArrowRight, ShoppingBag } from "lucide-react";

type State = "loading" | "success" | "pending" | "failed";

const SafepayReturn = () => {
  const [searchParams] = useSearchParams();
  const { clearCart } = useCart();
  const [state, setState] = useState<State>("loading");
  const [purpose, setPurpose] = useState<string>("");
  const [message, setMessage] = useState("Verifying your payment with Safepay...");
  const verifiedRef = useRef(false);

  useEffect(() => {
    if (verifiedRef.current) return;
    verifiedRef.current = true;

    const tracker =
      searchParams.get("tracker") ||
      sessionStorage.getItem("safepay_pending_tracker") ||
      "";

    if (!tracker) {
      setState("failed");
      setMessage("No payment reference found. If you completed a payment, please contact support with your order number.");
      return;
    }

    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("safepay-verify", {
          body: { tracker },
        });
        if (error) throw error;
        const result = data as { status?: string; state?: string; purpose?: string; error?: string };
        const isProductOrder =
          result?.purpose === "product_order" ||
          sessionStorage.getItem("safepay_pending_purpose") === "product_order";
        setPurpose(isProductOrder ? "product_order" : "wallet_topup");

        if (result?.status === "paid") {
          setState("success");
          if (isProductOrder) {
            setMessage("Payment successful! Your order is confirmed and will be dispatched within 1–2 business days. Delivery normally takes 3–5 business days after dispatch.");
            clearCart();
          } else {
            setMessage("Payment successful! Your wallet has been credited.");
          }
          sessionStorage.removeItem("safepay_pending_tracker");
          sessionStorage.removeItem("safepay_pending_purpose");
          sessionStorage.removeItem("safepay_pending_order_id");
        } else if (result?.status === "failed" || result?.status === "cancelled") {
          setState("failed");
          setMessage(
            isProductOrder
              ? "Payment was not completed, so your order has not been confirmed and you have not been charged. Your cart items are still saved."
              : "Payment was not completed. You have not been charged."
          );
          sessionStorage.removeItem("safepay_pending_tracker");
          sessionStorage.removeItem("safepay_pending_purpose");
          sessionStorage.removeItem("safepay_pending_order_id");
        } else {
          setState("pending");
          setMessage(
            isProductOrder
              ? "Payment is still processing. Safepay will confirm it automatically — your order will be marked paid as soon as confirmation arrives, even if you close this page."
              : "Payment is still processing. It may take a moment to reflect in your wallet."
          );
        }
      } catch (err) {
        console.error("Verify failed:", err);
        setState("failed");
        setMessage(err instanceof Error ? err.message : "Could not verify payment.");
      }
    })();
  }, [searchParams, clearCart]);

  const isProductOrder = purpose === "product_order";

  return (
    <Layout>
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center space-y-4">
          {state === "loading" && (
            <Loader2 className="w-12 h-12 mx-auto animate-spin text-primary" />
          )}
          {state === "success" && (
            <CheckCircle2 className="w-16 h-16 mx-auto text-green-600" />
          )}
          {state === "pending" && (
            <Loader2 className="w-16 h-16 mx-auto text-yellow-600" />
          )}
          {state === "failed" && (
            <XCircle className="w-16 h-16 mx-auto text-red-600" />
          )}

          <h1 className="font-display text-2xl font-bold">
            {state === "loading" && "Verifying payment"}
            {state === "success" && "Payment successful"}
            {state === "pending" && "Payment processing"}
            {state === "failed" && "Payment not completed"}
          </h1>
          <p className="text-muted-foreground">{message}</p>

          <div className="pt-2 space-y-2">
            {isProductOrder && state === "success" ? (
              <>
                <Button asChild className="w-full">
                  <Link to="/products">
                    Continue shopping <ShoppingBag className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/dashboard">
                    View my orders <ArrowRight className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
              </>
            ) : isProductOrder && state === "failed" ? (
              <Button asChild className="w-full">
                <Link to="/products">
                  Back to products <ShoppingBag className="ml-2 w-4 h-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild className="w-full">
                <Link to="/dashboard">
                  Back to dashboard <ArrowRight className="ml-2 w-4 h-4" />
                </Link>
              </Button>
            )}
            <p className="text-xs text-muted-foreground pt-2">
              Need help with this payment?{" "}
              <Link to="/complaints" className="text-primary underline underline-offset-2">
                Contact support
              </Link>
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default SafepayReturn;
