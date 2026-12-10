import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Wallet } from "lucide-react";
import { z } from "zod";

const withdrawalSchema = z.object({
  amount: z.number().min(1000, "Minimum withdrawal is 1,000 PKR"),
  bank_name: z.string().trim().min(1, "Bank name is required").max(100, "Bank name must be less than 100 characters"),
  account_title: z.string().trim().min(1, "Account title is required").max(100, "Account title must be less than 100 characters"),
  account_number: z.string().trim().min(1, "Account number is required").max(50, "Account number must be less than 50 characters"),
  cnic: z.string().trim().regex(/^[0-9]{13}$/, "Enter your 13-digit CNIC number (without dashes)"),
});

interface WithdrawalRequestDialogProps {
  userId: string;
  walletBalance: number;
  onSuccess: () => void;
}

interface WithdrawalAvailability {
  balance: number;
  held: number;
  available: number;
  immature: number;
  minimum: number;
  hold_days: number;
  next_unlock_at: string | null;
}

export const WithdrawalRequestDialog = ({
  // userId kept for call-site compatibility; the RPC uses auth.uid().
  userId: _userId,
  walletBalance,
  onSuccess,
}: WithdrawalRequestDialogProps) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState({
    amount: "",
    bank_name: "",
    account_title: "",
    account_number: "",
    cnic: "",
  });
  const [availability, setAvailability] = useState<WithdrawalAvailability | null>(null);

  // Show the real withdrawable amount (7-day maturity applied) so members
  // are not surprised by a failed submit.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    supabase.rpc("get_withdrawal_availability").then(({ data, error }) => {
      if (cancelled || error || !data) return;
      const result = data as { success: boolean } & Partial<WithdrawalAvailability>;
      if (result.success) {
        setAvailability({
          balance: result.balance ?? walletBalance,
          held: result.held ?? 0,
          available: result.available ?? 0,
          immature: result.immature ?? 0,
          minimum: result.minimum ?? 1000,
          hold_days: result.hold_days ?? 7,
          next_unlock_at: result.next_unlock_at ?? null,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, walletBalance]);

  const holdLabel = availability
    ? availability.hold_days === 1
      ? "24 hours"
      : `${availability.hold_days} days`
    : "24 hours";
  const unlockText = availability?.next_unlock_at
    ? new Date(availability.next_unlock_at).toLocaleDateString("en-PK", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;
  const belowMinimum =
    availability !== null && availability.available < availability.minimum;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const amount = parseFloat(formData.amount);
    
    if (isNaN(amount)) {
      setErrors({ amount: "Please enter a valid amount" });
      return;
    }

    const maxWithdrawable = availability?.available ?? walletBalance;
    if (amount > maxWithdrawable) {
      setErrors({
        amount: `Only ${maxWithdrawable.toLocaleString()} PKR is withdrawable right now${unlockText ? `; the rest unlocks on ${unlockText}` : ""}.`,
      });
      return;
    }

    const result = withdrawalSchema.safeParse({
      amount,
      bank_name: formData.bank_name,
      account_title: formData.account_title,
      account_number: formData.account_number,
      cnic: formData.cnic.replace(/-/g, ""),
    });

    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        if (err.path[0]) {
          fieldErrors[err.path[0] as string] = err.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    setIsLoading(true);

    try {
      // v2: create_withdrawal holds the amount, enforces the minimum and
      // the 7-day credit-maturity rule, and saves payout details (CNIC).
      const { data, error } = await supabase.rpc("create_withdrawal", {
        p_amount: Math.round(result.data.amount),
        p_bank_name: result.data.bank_name,
        p_account_title: result.data.account_title,
        p_account_number: result.data.account_number,
        p_cnic: result.data.cnic,
      });

      if (error) throw error;

      const rpcResult = data as {
        success: boolean;
        error?: string;
        available?: number;
        minimum?: number;
        next_unlock_at?: string | null;
      };
      if (!rpcResult.success) {
        const unlock = rpcResult.next_unlock_at
          ? new Date(rpcResult.next_unlock_at).toLocaleDateString("en-PK", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })
          : null;
        const message =
          rpcResult.error === "below_minimum"
            ? `Minimum withdrawal is ${(rpcResult.minimum ?? 1000).toLocaleString()} PKR.`
            : rpcResult.error === "insufficient_available_balance"
              ? `Only ${(rpcResult.available ?? 0).toLocaleString()} PKR is withdrawable right now. Bonuses become withdrawable ${holdLabel} after credit${unlock ? `; your next amount unlocks on ${unlock}` : ""}.`
              : rpcResult.error === "cnic_required"
                ? "A valid CNIC is required before your first withdrawal."
                : rpcResult.error || "Withdrawal request failed.";
        throw new Error(message);
      }

      toast({
        title: "Withdrawal requested",
        description: "Your withdrawal request has been submitted for review. The amount is held until it is paid or released.",
      });

      setFormData({
        amount: "",
        bank_name: "",
        account_title: "",
        account_number: "",
        cnic: "",
      });
      setOpen(false);
      onSuccess();
    } catch (error) {
      console.error("Error submitting withdrawal:", error);
      toast({
        title: "Error",
        description: (error instanceof Error ? error.message : undefined) || "Failed to submit withdrawal request. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-auto flex-col py-4 gap-2">
          <Wallet className="w-5 h-5" />
          <span className="text-xs">Withdraw</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Request Withdrawal</DialogTitle>
          <DialogDescription>
            Enter your bank details and amount to withdraw. Minimum withdrawal is 1,000 PKR, and
            bonuses become withdrawable {holdLabel} after credit. Wallet balance:{" "}
            <span className="font-semibold">{walletBalance.toLocaleString()} PKR</span>
            {availability && (
              <>
                {" · "}Withdrawable now:{" "}
                <span className="font-semibold">
                  {availability.available.toLocaleString()} PKR
                </span>
              </>
            )}
          </DialogDescription>
          {availability && availability.immature > 0 && (
            <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              {availability.immature.toLocaleString()} PKR is still in the{" "}
              {holdLabel} waiting period
              {unlockText ? ` and unlocks on ${unlockText}` : ""}. You can submit a
              withdrawal once your withdrawable amount reaches{" "}
              {availability.minimum.toLocaleString()} PKR.
            </div>
          )}
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount (PKR) *</Label>
              <Input
                id="amount"
                name="amount"
                type="number"
                value={formData.amount}
                onChange={handleChange}
                placeholder="Enter amount"
                min="1000"
                max={walletBalance}
                className={errors.amount ? "border-destructive" : ""}
              />
              {errors.amount && (
                <p className="text-sm text-destructive">{errors.amount}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="bank_name">Bank Name *</Label>
              <Input
                id="bank_name"
                name="bank_name"
                value={formData.bank_name}
                onChange={handleChange}
                placeholder="e.g. JazzCash, Easypaisa, HBL"
                className={errors.bank_name ? "border-destructive" : ""}
              />
              {errors.bank_name && (
                <p className="text-sm text-destructive">{errors.bank_name}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_title">Account Title *</Label>
              <Input
                id="account_title"
                name="account_title"
                value={formData.account_title}
                onChange={handleChange}
                placeholder="Enter account holder name"
                className={errors.account_title ? "border-destructive" : ""}
              />
              {errors.account_title && (
                <p className="text-sm text-destructive">{errors.account_title}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="account_number">Account Number *</Label>
              <Input
                id="account_number"
                name="account_number"
                value={formData.account_number}
                onChange={handleChange}
                placeholder="Enter account/phone number"
                className={errors.account_number ? "border-destructive" : ""}
              />
              {errors.account_number && (
                <p className="text-sm text-destructive">{errors.account_number}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="cnic">CNIC Number *</Label>
              <Input
                id="cnic"
                name="cnic"
                value={formData.cnic}
                onChange={handleChange}
                placeholder="35202-1234567-1"
                className={errors.cnic ? "border-destructive" : ""}
              />
              {errors.cnic ? (
                <p className="text-sm text-destructive">{errors.cnic}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Required before your first withdrawal. Payouts go only to an account in your own name.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || walletBalance < 1000 || belowMinimum}
            >
              {isLoading ? "Submitting..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
