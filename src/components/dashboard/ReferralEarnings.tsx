import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Gift, Users, TrendingUp, Package, Layers } from "lucide-react";

interface ReferralEarningsProps {
  userId: string;
}

interface EarningsByStream {
  joiningLevel1: number;
  joiningLevel2: number;
  product: number;
  passive: number;
  total: number;
}

export const ReferralEarnings = ({ userId }: ReferralEarningsProps) => {
  const [earnings, setEarnings] = useState<EarningsByStream>({
    joiningLevel1: 0,
    joiningLevel2: 0,
    product: 0,
    passive: 0,
    total: 0,
  });
  const [directCount, setDirectCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const fetchReferralStats = useCallback(async () => {
    if (!userId) return;
    try {
      const [bonusRes, referralRes] = await Promise.all([
        supabase
          .from("referral_bonuses")
          .select("level, bonus_amount, source_type, status")
          .eq("beneficiary_id", userId),
        supabase
          .from("referrals")
          .select("referred_id")
          .eq("referrer_id", userId),
      ]);

      if (bonusRes.error) throw bonusRes.error;

      const totals: EarningsByStream = {
        joiningLevel1: 0,
        joiningLevel2: 0,
        product: 0,
        passive: 0,
        total: 0,
      };
      (bonusRes.data || []).forEach((b) => {
        if (b.status !== "credited") return; // reversed bonuses do not count
        if (b.source_type === "joining" && b.level === 1) totals.joiningLevel1 += b.bonus_amount;
        else if (b.source_type === "joining" && b.level === 2) totals.joiningLevel2 += b.bonus_amount;
        else if (b.source_type === "product") totals.product += b.bonus_amount;
        else if (b.source_type === "passive") totals.passive += b.bonus_amount;
        totals.total += b.bonus_amount;
      });
      setEarnings(totals);

      const referredIds = (referralRes.data || []).map((r) => r.referred_id);
      setDirectCount(referredIds.length);
      if (referredIds.length > 0) {
        // Downline profiles are not directly readable (RLS); the team RPC
        // reports each direct member's kit, which marks them active.
        const { data: team } = await supabase.rpc("get_my_team", { p_max_depth: 1 });
        setActiveCount((team || []).filter((m) => m.package_name !== "No kit yet").length);
      } else {
        setActiveCount(0);
      }
    } catch (error) {
      console.error("Error fetching referral stats:", error);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchReferralStats();
    if (!userId) return;
    const channel = supabase
      .channel("referral-earnings")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "referral_bonuses", filter: `beneficiary_id=eq.${userId}` },
        () => fetchReferralStats(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchReferralStats]);

  if (isLoading) {
    return (
      <div className="bg-card rounded-2xl border border-border p-6">
        <div className="flex items-center gap-3 mb-4">
          <Gift className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-bold text-foreground">Referral Earnings</h2>
        </div>
        <div className="flex justify-center py-8">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  const streams = [
    { icon: Package, label: "Joining bonuses — Level 1", value: earnings.joiningLevel1 },
    { icon: Users, label: "Joining bonuses — Level 2", value: earnings.joiningLevel2 },
    { icon: TrendingUp, label: "Direct product bonuses", value: earnings.product },
    { icon: Layers, label: "Passive income", value: earnings.passive },
  ];

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Gift className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-bold text-foreground">Referral Earnings</h2>
        </div>
        <span className="text-sm text-muted-foreground">
          {activeCount}/{directCount} direct members active
        </span>
      </div>

      <div className="rounded-xl bg-gradient-hero p-4 mb-4 text-primary-foreground">
        <p className="text-sm opacity-80">Total bonus earnings</p>
        <p className="font-display text-3xl font-bold">{earnings.total.toLocaleString()} PKR</p>
      </div>

      <ul className="space-y-2">
        {streams.map((s) => (
          <li
            key={s.label}
            className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
          >
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <s.icon className="w-4 h-4 text-primary" /> {s.label}
            </span>
            <span className="font-semibold text-foreground">{s.value.toLocaleString()} PKR</span>
          </li>
        ))}
      </ul>

      <p className="text-xs text-muted-foreground mt-4">
        Bonuses are credited after the related payment is verified and are reversed if that
        purchase is refunded. Earnings depend on genuine product sales — no income is guaranteed.
      </p>
    </div>
  );
};
