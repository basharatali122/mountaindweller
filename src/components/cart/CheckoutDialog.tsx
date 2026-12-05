import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCart, CartItem } from "@/contexts/CartContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MapPin, Phone, Building2, FileText, CreditCard, Wallet } from "lucide-react";
import { PolicyLinks } from "@/components/legal/PolicyLinks";

interface CheckoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClose: () => void;
}

export const CheckoutDialog = ({ open, onOpenChange, onClose }: CheckoutDialogProps) => {
  const { items, clearCart, totalAmount } = useCart();
  const [isProcessing, setIsProcessing] = useState(false);
  // Direct Safepay checkout stays hidden until the edge functions are deployed
  // and a sandbox payment has passed; flip VITE_SAFEPAY_CHECKOUT_ENABLED=true
  // in Vercel env to enable it. Wallet checkout is the live path until then.
  const safepayCheckoutEnabled = import.meta.env.VITE_SAFEPAY_CHECKOUT_ENABLED === "true";
  const [paymentMethod, setPaymentMethod] = useState<"safepay" | "wallet">(
    safepayCheckoutEnabled ? "safepay" : "wallet",
  );
  const [formData, setFormData] = useState({
    address: "",
    phone: "",
    city: "",
    notes: "",
  });
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.address.trim()) {
      toast({
        title: "Address Required",
        description: "Please enter your delivery address.",
        variant: "destructive",
      });
      return;
    }

    if (!formData.phone.trim()) {
      toast({
        title: "Phone Required",
        description: "Please enter your phone number.",
        variant: "destructive",
      });
      return;
    }

    if (!formData.city.trim()) {
      toast({
        title: "City Required",
        description: "Please enter your city.",
        variant: "destructive",
      });
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session?.user) {
      toast({
        title: "Login Required",
        description: "Please login to complete your purchase.",
        variant: "destructive",
      });
      onOpenChange(false);
      navigate("/auth");
      return;
    }

    setIsProcessing(true);

    try {
      const cartItems = items.map((item) => ({
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
      }));

      if (paymentMethod === "safepay") {
        // Direct product checkout: the server creates a pending order priced
        // from the database, then returns a Safepay hosted-checkout URL.
        // The order is marked paid only after Safepay confirms payment
        // (webhook / return-page verification), never from the browser alone.
        const redirectUrl = `${window.location.origin}/safepay/return`;
        const { data, error } = await supabase.functions.invoke("safepay-create-product-checkout", {
          body: {
            items: cartItems,
            delivery_address: formData.address.trim(),
            delivery_phone: formData.phone.trim(),
            delivery_city: formData.city.trim(),
            delivery_notes: formData.notes.trim() || null,
            redirect_url: redirectUrl,
          },
        });

        if (error) throw error;
        const result = data as { url?: string; tracker?: string; order_id?: string; error?: string };
        if (!result?.url) {
          throw new Error(result?.error || "Could not start online payment");
        }

        if (result.tracker) {
          sessionStorage.setItem("safepay_pending_tracker", result.tracker);
        }
        sessionStorage.setItem("safepay_pending_purpose", "product_order");
        if (result.order_id) {
          sessionStorage.setItem("safepay_pending_order_id", result.order_id);
        }
        window.location.href = result.url;
        return;
      }

      // v2: the RPC derives the buyer from auth.uid() and prices the order
      // from the database; no client-supplied user id is sent or trusted.
      const { data, error } = await supabase.rpc("purchase_products", {
        p_items: cartItems,
        p_delivery_address: formData.address.trim(),
        p_delivery_phone: formData.phone.trim(),
        p_delivery_city: formData.city.trim(),
        p_delivery_notes: formData.notes.trim() || null,
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string; order_id?: string; total_amount?: number };

      if (!result.success) {
        throw new Error(result.error || "Purchase failed");
      }

      toast({
        title: "Order Placed Successfully!",
        description: `Your order of ${totalAmount.toLocaleString()} PKR has been placed and will be delivered soon.`,
      });

      clearCart();
      setFormData({ address: "", phone: "", city: "", notes: "" });
      onOpenChange(false);
      onClose();
    } catch (error) {
      console.error("Checkout error:", error);
      toast({
        title: "Order Failed",
        description: (error instanceof Error ? error.message : undefined) || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            Delivery Details
          </DialogTitle>
          <DialogDescription>
            Provide your delivery information and choose how to pay. Delivery across Pakistan normally takes 3–5 business days after dispatch.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="address" className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Delivery Address *
            </Label>
            <Input
              id="address"
              name="address"
              placeholder="Enter your full delivery address"
              value={formData.address}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone" className="flex items-center gap-2">
              <Phone className="h-4 w-4" />
              Phone Number *
            </Label>
            <Input
              id="phone"
              name="phone"
              type="tel"
              placeholder="Enter your phone number"
              value={formData.phone}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="city" className="flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              City *
            </Label>
            <Input
              id="city"
              name="city"
              placeholder="Enter your city"
              value={formData.city}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Delivery Notes (Optional)
            </Label>
            <Textarea
              id="notes"
              name="notes"
              placeholder="Any special instructions for delivery..."
              value={formData.notes}
              onChange={handleInputChange}
              rows={3}
            />
          </div>

          <div className="bg-secondary/50 rounded-lg p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Items:</span>
              <span>{items.length} products</span>
            </div>
            <div className="flex justify-between font-semibold text-lg">
              <span>Total:</span>
              <span className="text-primary">{totalAmount.toLocaleString()} PKR</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Payment Method *</Label>
            <div className="grid grid-cols-1 gap-2">
              {safepayCheckoutEnabled && (
              <button
                type="button"
                onClick={() => setPaymentMethod("safepay")}
                className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                  paymentMethod === "safepay" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/50"
                }`}
                aria-pressed={paymentMethod === "safepay"}
              >
                <CreditCard className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                <span>
                  <span className="block font-medium text-sm">Pay online (Safepay)</span>
                  <span className="block text-xs text-muted-foreground">
                    Debit/credit card or wallet on Safepay's secure checkout. Your order is
                    confirmed once Safepay verifies the payment.
                  </span>
                </span>
              </button>
              )}
              <button
                type="button"
                onClick={() => setPaymentMethod("wallet")}
                className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                  paymentMethod === "wallet" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/50"
                }`}
                aria-pressed={paymentMethod === "wallet"}
              >
                <Wallet className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                <span>
                  <span className="block font-medium text-sm">Pay from wallet balance</span>
                  <span className="block text-xs text-muted-foreground">
                    Deducted from your Mountain Dweller wallet. Add funds first from your
                    dashboard if your balance is low.
                  </span>
                </span>
              </button>
            </div>
          </div>

          <PolicyLinks />

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isProcessing}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isProcessing}>
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                paymentMethod === "safepay" ? "Continue to Safepay" : "Confirm Order"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
