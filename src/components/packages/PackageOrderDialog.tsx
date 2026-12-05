import { useEffect, useState } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MapPin, Phone, Building2, FileText, Package } from "lucide-react";
import { PolicyLinks } from "@/components/legal/PolicyLinks";

interface PackageOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageId: string;
  packageName: string;
  packageAmount: number;
  level1Bonus: number;
  level2Bonus: number;
  lcValue: number;
  onSuccess: () => void;
}

export const PackageOrderDialog = ({
  open,
  onOpenChange,
  packageId,
  packageName,
  packageAmount,
  level1Bonus,
  level2Bonus,
  lcValue,
  onSuccess,
}: PackageOrderDialogProps) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [formData, setFormData] = useState({
    address: "",
    phone: "",
    city: "",
    notes: "",
  });
  const { toast } = useToast();
  const navigate = useNavigate();

  // Load the current distributor terms version so acceptance is recorded
  // against the exact version shown before payment.
  useEffect(() => {
    if (!open) return;
    supabase.rpc("get_current_terms").then(({ data }) => {
      const terms = data as { version?: string | null } | null;
      setTermsVersion(terms?.version ?? null);
    });
  }, [open]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.address.trim()) {
      toast({ title: "Address Required", description: "Please enter your delivery address.", variant: "destructive" });
      return;
    }
    if (!formData.phone.trim()) {
      toast({ title: "Phone Required", description: "Please enter your phone number.", variant: "destructive" });
      return;
    }
    if (!formData.city.trim()) {
      toast({ title: "City Required", description: "Please enter your city.", variant: "destructive" });
      return;
    }
    if (!termsVersion) {
      toast({ title: "Terms unavailable", description: "Distributor terms could not be loaded. Please try again.", variant: "destructive" });
      return;
    }
    if (!termsAccepted) {
      toast({ title: "Terms required", description: "Please accept the Distributor Terms to continue.", variant: "destructive" });
      return;
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      toast({ title: "Login Required", description: "Please login to complete your purchase.", variant: "destructive" });
      onOpenChange(false);
      navigate("/auth?next=/packages");
      return;
    }

    setIsProcessing(true);
    try {
      // Record the pre-payment terms acceptance, then purchase. The RPC
      // refuses the joining payment without this acceptance on file.
      const { data: acceptData, error: acceptError } = await supabase.rpc("accept_terms", {
        p_version: termsVersion,
        p_context: "package_joining",
        p_user_agent: navigator.userAgent,
      });
      if (acceptError) throw acceptError;
      const acceptResult = acceptData as { success: boolean; error?: string };
      if (!acceptResult.success) {
        throw new Error(acceptResult.error || "Could not record terms acceptance");
      }

      const { data, error } = await supabase.rpc("purchase_package", {
        p_package_id: packageId,
        p_terms_version: termsVersion,
        p_delivery_address: formData.address.trim(),
        p_delivery_phone: formData.phone.trim(),
        p_delivery_city: formData.city.trim(),
        p_delivery_notes: formData.notes.trim() || undefined,
      });
      if (error) throw error;

      const result = data as { success: boolean; error?: string; order_id?: string };
      if (!result.success) {
        throw new Error(
          result.error === "insufficient_balance"
            ? "Your wallet balance is not enough for this kit. Add funds from your dashboard first."
            : result.error || "Purchase failed",
        );
      }

      toast({
        title: "Starter Kit Order Placed!",
        description: `Your ${packageName} starter kit order of ${packageAmount.toLocaleString()} PKR has been placed successfully.`,
      });

      setFormData({ address: "", phone: "", city: "", notes: "" });
      setTermsAccepted(false);
      onOpenChange(false);
      onSuccess();
    } catch (error) {
      console.error("Package order error:", error);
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
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            Order {packageName} Starter Kit
          </DialogTitle>
          <DialogDescription>
            Review the kit summary and terms below, then provide delivery information. The kit
            price is paid from your wallet balance.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Pre-payment summary: price, bonuses, LC and key terms */}
          <div className="bg-primary/10 border border-primary/20 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-foreground">{packageName} Starter Kit</p>
                <p className="text-sm text-muted-foreground">Product bundle + distributor account</p>
              </div>
              <p className="text-xl font-bold text-primary">{packageAmount.toLocaleString()} PKR</p>
            </div>
            <div className="text-sm text-muted-foreground space-y-1 pt-1">
              <p>Joining bonus when your sponsored member buys this kit: Level 1 {level1Bonus.toLocaleString()} PKR, Level 2 {level2Bonus.toLocaleString()} PKR.</p>
              <p>This kit earns {lcValue} LC for you and {lcValue} LC for your sponsor.</p>
              <p>Cooling-off: full refund within 7 days of joining. Buy-back: resalable unopened kit products within 30 days, less bonuses already paid.</p>
              <p>Bonuses depend on genuine product sales. No income is guaranteed.</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address" className="flex items-center gap-2">
              <MapPin className="h-4 w-4" /> Delivery Address *
            </Label>
            <Input id="address" name="address" placeholder="Enter your full delivery address" value={formData.address} onChange={handleInputChange} required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone" className="flex items-center gap-2">
              <Phone className="h-4 w-4" /> Phone Number *
            </Label>
            <Input id="phone" name="phone" type="tel" placeholder="03xx-xxxxxxx" value={formData.phone} onChange={handleInputChange} required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="city" className="flex items-center gap-2">
              <Building2 className="h-4 w-4" /> City *
            </Label>
            <Input id="city" name="city" placeholder="Enter your city" value={formData.city} onChange={handleInputChange} required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes" className="flex items-center gap-2">
              <FileText className="h-4 w-4" /> Delivery Notes (optional)
            </Label>
            <Textarea id="notes" name="notes" placeholder="Any special delivery instructions" value={formData.notes} onChange={handleInputChange} rows={2} />
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-border p-3">
            <Checkbox
              id="terms"
              checked={termsAccepted}
              onCheckedChange={(checked) => setTermsAccepted(checked === true)}
            />
            <Label htmlFor="terms" className="text-sm leading-relaxed cursor-pointer">
              I have read and accept the MountainDweller Distributor Terms
              {termsVersion ? ` (version ${termsVersion})` : ""}, including the bonus rules,
              cooling-off and buy-back terms shown above.
            </Label>
          </div>

          <PolicyLinks />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isProcessing}>
              Cancel
            </Button>
            <Button type="submit" disabled={isProcessing || !termsAccepted}>
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...
                </>
              ) : (
                `Pay ${packageAmount.toLocaleString()} PKR`
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
