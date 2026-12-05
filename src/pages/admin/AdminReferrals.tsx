import { useState, useEffect } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCircle, Clock, Users, Gift, Package, TrendingUp, Layers } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface ReferralBonus {
  id: string;
  beneficiary_id: string;
  source_user_id: string;
  level: number;
  bonus_amount: number;
  source_type: "joining" | "product" | "passive";
  status: string;
  created_at: string;
  beneficiary_email?: string;
  source_email?: string;
}

interface Referral {
  id: string;
  referrer_id: string;
  referred_id: string;
  created_at: string;
  referrer_email?: string;
  referred_email?: string;
  activated: boolean;
  joining_bonus: number;
}

interface Stats {
  totalReferrals: number;
  activatedReferrals: number;
  pendingReferrals: number;
  totalBonusPaid: number;
  joiningBonuses: number;
  productBonuses: number;
  passiveBonuses: number;
  level1Bonuses: number;
  level2Bonuses: number;
}

const SOURCE_LABELS: Record<string, string> = {
  joining: "Joining",
  product: "Product",
  passive: "Passive",
};

const AdminReferrals = () => {
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [bonuses, setBonuses] = useState<ReferralBonus[]>([]);
  const [stats, setStats] = useState<Stats>({
    totalReferrals: 0,
    activatedReferrals: 0,
    pendingReferrals: 0,
    totalBonusPaid: 0,
    joiningBonuses: 0,
    productBonuses: 0,
    passiveBonuses: 0,
    level1Bonuses: 0,
    level2Bonuses: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, email, current_package_id");

      const emailMap = new Map<string, string>();
      const packageMap = new Map<string, string | null>();
      profilesData?.forEach((p) => {
        emailMap.set(p.id, p.email);
        packageMap.set(p.id, p.current_package_id);
      });

      const { data: referralsData, error: refError } = await supabase
        .from("referrals")
        .select("*")
        .order("created_at", { ascending: false });

      if (refError) throw refError;

      const { data: bonusesData, error: bonusError } = await supabase
        .from("referral_bonuses")
        .select("*")
        .order("created_at", { ascending: false });

      if (bonusError) throw bonusError;

      const credited = (bonusesData || []).filter((b) => b.status === "credited");

      // Joining bonus paid to the referrer when this referred member joined.
      const joiningBonusBySource = new Map<string, number>();
      credited
        .filter((b) => b.source_type === "joining" && b.level === 1)
        .forEach((b) => {
          joiningBonusBySource.set(
            b.source_user_id,
            (joiningBonusBySource.get(b.source_user_id) || 0) + b.bonus_amount,
          );
        });

      const enrichedReferrals: Referral[] = (referralsData || []).map((r) => ({
        ...r,
        referrer_email: emailMap.get(r.referrer_id) || "Unknown",
        referred_email: emailMap.get(r.referred_id) || "Unknown",
        activated: !!packageMap.get(r.referred_id),
        joining_bonus: joiningBonusBySource.get(r.referred_id) || 0,
      }));
      setReferrals(enrichedReferrals);

      const enrichedBonuses: ReferralBonus[] = (bonusesData || []).map((b) => ({
        ...b,
        beneficiary_email: emailMap.get(b.beneficiary_id) || "Unknown",
        source_email: emailMap.get(b.source_user_id) || "Unknown",
      }));
      setBonuses(enrichedBonuses);

      const sum = (rows: typeof credited) => rows.reduce((s, b) => s + b.bonus_amount, 0);
      const joiningBonuses = sum(credited.filter((b) => b.source_type === "joining"));
      const productBonuses = sum(credited.filter((b) => b.source_type === "product"));
      const passiveBonuses = sum(credited.filter((b) => b.source_type === "passive"));

      setStats({
        totalReferrals: enrichedReferrals.length,
        activatedReferrals: enrichedReferrals.filter((r) => r.activated).length,
        pendingReferrals: enrichedReferrals.filter((r) => !r.activated).length,
        totalBonusPaid: joiningBonuses + productBonuses + passiveBonuses,
        joiningBonuses,
        productBonuses,
        passiveBonuses,
        level1Bonuses: sum(credited.filter((b) => b.source_type === "joining" && b.level === 1)),
        level2Bonuses: sum(credited.filter((b) => b.source_type === "joining" && b.level === 2)),
      });
    } catch (error) {
      console.error("Error fetching referral data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <AdminLayout title="Referrals" description="View referral network and bonuses">
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-96" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Referrals" description="View referral network and bonuses">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Referrals</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalReferrals}</div>
            <p className="text-xs text-muted-foreground">
              {stats.activatedReferrals} activated, {stats.pendingReferrals} pending
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Bonuses Paid</CardTitle>
            <Gift className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-accent">{stats.totalBonusPaid.toLocaleString()} PKR</div>
            <p className="text-xs text-muted-foreground">Credited bonuses (reversals excluded)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Joining Bonuses</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-gold">{stats.joiningBonuses.toLocaleString()} PKR</div>
            <p className="text-xs text-muted-foreground">
              L1 {stats.level1Bonuses.toLocaleString()} · L2 {stats.level2Bonuses.toLocaleString()}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Product + Passive</CardTitle>
            <Layers className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-500">
              {(stats.productBonuses + stats.passiveBonuses).toLocaleString()} PKR
            </div>
            <p className="text-xs text-muted-foreground">
              Product {stats.productBonuses.toLocaleString()} · Passive {stats.passiveBonuses.toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="bonuses" className="space-y-4">
        <TabsList>
          <TabsTrigger value="bonuses">Bonus History</TabsTrigger>
          <TabsTrigger value="referrals">Referral Network</TabsTrigger>
        </TabsList>

        <TabsContent value="bonuses">
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Beneficiary</TableHead>
                  <TableHead>From Member</TableHead>
                  <TableHead>Level</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Bonus</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bonuses.map((bonus) => (
                  <TableRow key={bonus.id}>
                    <TableCell>
                      <span className="text-sm font-medium">{bonus.beneficiary_email}</span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-muted-foreground">{bonus.source_email}</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={bonus.level === 1 ? "default" : "secondary"}>
                        Level {bonus.level}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {SOURCE_LABELS[bonus.source_type] || bonus.source_type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {bonus.status === "credited" ? (
                        <Badge className="bg-primary/10 text-primary">
                          <CheckCircle className="w-3 h-3 mr-1" /> Credited
                        </Badge>
                      ) : (
                        <Badge variant="outline">Reversed</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-medium text-accent">{bonus.bonus_amount.toLocaleString()} PKR</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(bonus.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {bonuses.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                No bonus history found
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="referrals">
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Referrer</TableHead>
                  <TableHead>Referred Member</TableHead>
                  <TableHead>Joining Bonus</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {referrals.map((referral) => (
                  <TableRow key={referral.id}>
                    <TableCell>
                      <span className="text-sm font-medium">{referral.referrer_email}</span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-muted-foreground">{referral.referred_email}</span>
                    </TableCell>
                    <TableCell>
                      {referral.joining_bonus > 0 ? (
                        <span className="font-medium text-accent">{referral.joining_bonus.toLocaleString()} PKR</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {referral.activated ? (
                        <Badge className="bg-primary/10 text-primary">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Activated
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          <Clock className="w-3 h-3 mr-1" />
                          Pending
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(referral.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {referrals.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                No referrals found
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <TrendingUp className="w-4 h-4" />
        Activated means the referred member has purchased a joining kit. Reversed bonuses are
        shown for audit but excluded from totals.
      </div>
    </AdminLayout>
  );
};

export default AdminReferrals;
