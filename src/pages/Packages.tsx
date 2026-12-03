import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { supabase } from "@/integrations/supabase/client";
import { PurchasePackageDialog } from "@/components/packages/PurchasePackageDialog";
import { EarningsDisclaimer } from "@/components/legal/EarningsDisclaimer";
import { Package, CheckCircle, Star, Crown, Gem, ShoppingBag } from "lucide-react";
import { FadeIn, Stagger, StaggerItem, AuroraBackground, Tilt3D } from "@/components/anim/Primitives";
import type { User } from "@supabase/supabase-js";
import { usePageMeta } from "@/hooks/usePageMeta";

interface PackageData {
  id: string;
  name: string;
  investment_amount: number;
  bonus_amount: number;
  level1_bonus: number;
  level2_bonus: number;
  level3_bonus: number;
  features: string[];
  products_included: string[];
}

const packageIcons: Record<string, typeof Package> = {
  Starter: Package,
  Growth: Star,
  Premium: Crown,
  Elite: Gem,
};

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

const Packages = () => {
  usePageMeta({
    title: "Starter Kits & Distributor Packages | Mountain Dweller",
    description:
      "Mountain Dweller product starter kits for distributors in Pakistan: products included, kit prices in PKR, fixed referral bonuses and buy-back terms.",
    path: "/packages",
  });

  const [user, setUser] = useState<User | null>(null);
  const [packages, setPackages] = useState<PackageData[]>([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [purchasedPackageIds, setPurchasedPackageIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user || null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => setUser(session?.user || null));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => { fetchPackages(); }, []);

  useEffect(() => {
    if (user) fetchUserData();
    else { setWalletBalance(0); setPurchasedPackageIds([]); }
  }, [user]);

  const fetchPackages = async () => {
    try {
      const { data, error } = await supabase
        .from("packages")
        .select("*")
        .eq("is_active", true)
        .order("investment_amount", { ascending: true });
      if (error) throw error;
      const mapped: PackageData[] = (data || []).map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        investment_amount: pkg.investment_amount,
        bonus_amount: pkg.bonus_amount,
        level1_bonus: pkg.level1_bonus ?? 0,
        level2_bonus: pkg.level2_bonus ?? 0,
        level3_bonus: pkg.level3_bonus ?? 0,
        features: toStringArray(pkg.features),
        products_included: toStringArray(pkg.products_included),
      }));
      setPackages(mapped);
    } catch (err) {
      console.error("Error fetching packages:", err);
    } finally { setIsLoading(false); }
  };

  const fetchUserData = async () => {
    if (!user) return;
    try {
      const [walletRes, ordersRes] = await Promise.all([
        supabase.from("wallets").select("balance").eq("user_id", user.id).maybeSingle(),
        supabase.from("order_items").select("product_id, orders!inner(user_id)").eq("orders.user_id", user.id),
      ]);
      setWalletBalance(walletRes.data?.balance || 0);
      const ids = ordersRes.data?.map(i => i.product_id) || [];
      setPurchasedPackageIds([...new Set(ids)]);
    } catch (err) {
      console.error("Error fetching user data:", err);
    }
  };

  const handlePurchaseSuccess = () => fetchUserData();

  if (isLoading) {
    return (
      <Layout>
        <div className="min-h-[70vh] flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <section className="relative pt-36 pb-24 overflow-hidden bg-gradient-hero">
        <AuroraBackground />
        <div className="container mx-auto px-4 relative z-10">
          <FadeIn className="max-w-3xl mx-auto text-center">
            <span className="inline-flex items-center gap-2 glass rounded-full px-4 py-2 mb-6 text-sm">
              <ShoppingBag className="w-4 h-4 text-primary" /> Product Starter Kits
            </span>
            <h1 className="font-display text-5xl md:text-7xl font-bold tracking-tight mb-6">
              Starter kits for <span className="text-gradient">distributors.</span>
            </h1>
            <p className="text-muted-foreground text-lg leading-relaxed">
              Each starter kit is a bundle of Mountain Dweller products together with a distributor
              account. The products included in every kit are listed on its card, along with the
              fixed referral bonuses that apply when customers you referred buy products.
            </p>
            <EarningsDisclaimer className="mt-8 text-left" />
            {user && (
              <div className="mt-8 inline-block glass rounded-2xl px-6 py-3">
                <span className="text-muted-foreground text-sm">Your Balance: </span>
                <span className="text-foreground font-bold text-lg">{walletBalance.toLocaleString()} PKR</span>
              </div>
            )}
          </FadeIn>
        </div>
      </section>

      <section className="py-24">
        <div className="container mx-auto px-4">
          <Stagger className="grid md:grid-cols-2 xl:grid-cols-4 gap-6 max-w-7xl mx-auto">
            {packages.map((pkg, index) => {
              const isPopular = index === 1;
              const IconComponent = packageIcons[pkg.name] || Package;
              return (
                <StaggerItem key={pkg.id}>
                  <Tilt3D>
                    <div className={`relative h-full rounded-3xl p-8 transition-all hover-lift flex flex-col ${
                      isPopular ? "bg-gradient-primary text-primary-foreground shadow-glow" : "bg-card border border-border"
                    }`}>
                      {isPopular && (
                        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                          <span className="bg-gradient-gold text-gold-foreground text-sm font-semibold px-4 py-1.5 rounded-full shadow-gold">Most Popular</span>
                        </div>
                      )}

                      <div className="text-center mb-6">
                        <div className={`w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center ${isPopular ? "bg-white/20" : "bg-gradient-primary shadow-glow"}`}>
                          <IconComponent className="w-8 h-8 text-white" />
                        </div>
                        <h3 className="font-display text-2xl font-bold mb-2">{pkg.name} Kit</h3>
                        <p className={`text-sm ${isPopular ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                          Product starter kit + distributor account
                        </p>
                      </div>

                      <div className="text-center mb-6">
                        <div className={`text-xs uppercase tracking-wider mb-2 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Kit Price</div>
                        <div className="font-display text-4xl font-bold">
                          {pkg.investment_amount.toLocaleString()}<span className="text-lg ml-1">PKR</span>
                        </div>
                      </div>

                      {pkg.products_included.length > 0 && (
                        <div className="mb-6">
                          <div className={`text-xs uppercase tracking-wider mb-3 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Products Included</div>
                          <ul className="space-y-2">
                            {pkg.products_included.map((item, ii) => (
                              <li key={ii} className="flex items-start gap-2 text-sm">
                                <CheckCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isPopular ? "text-white" : "text-primary"}`} />
                                <span className={isPopular ? "text-primary-foreground/90" : "text-muted-foreground"}>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className={`rounded-2xl p-5 mb-6 ${isPopular ? "bg-white/10" : "bg-secondary"}`}>
                        <div className={`text-xs uppercase tracking-wider mb-2 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Fixed Referral Bonuses</div>
                        <div className={`text-sm space-y-1 ${isPopular ? "text-white" : ""}`}>
                          <p>When a customer you referred buys this kit:</p>
                          <p className="font-display text-lg font-bold">
                            Level 1: {pkg.level1_bonus.toLocaleString()} PKR
                          </p>
                          {pkg.level2_bonus > 0 && (
                            <p className={`font-display text-base font-medium ${isPopular ? "text-white/80" : "text-muted-foreground"}`}>
                              Level 2: {pkg.level2_bonus.toLocaleString()} PKR
                            </p>
                          )}
                          {pkg.level3_bonus > 0 && (
                            <p className={`font-display text-base font-medium ${isPopular ? "text-white/80" : "text-muted-foreground"}`}>
                              Level 3: {pkg.level3_bonus.toLocaleString()} PKR
                            </p>
                          )}
                          <p className={`text-xs pt-1 ${isPopular ? "text-white/70" : "text-muted-foreground"}`}>
                            Bonuses are credited after the related sale is verified. Bonuses depend on
                            genuine product sales. No income is guaranteed.
                          </p>
                        </div>
                      </div>

                      {pkg.features.length > 0 && (
                        <ul className="space-y-3 mb-8">
                          {pkg.features.map((feature, fi) => (
                            <li key={fi} className="flex items-center gap-3">
                              <CheckCircle className={`w-5 h-5 shrink-0 ${isPopular ? "text-white" : "text-primary"}`} />
                              <span className={`text-sm ${isPopular ? "text-primary-foreground/90" : "text-muted-foreground"}`}>{feature}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="mt-auto">
                        <PurchasePackageDialog
                          packageId={pkg.id}
                          packageName={pkg.name}
                          investmentAmount={pkg.investment_amount}
                          bonusAmount={pkg.bonus_amount}
                          walletBalance={walletBalance}
                          isLoggedIn={!!user}
                          hasPackage={purchasedPackageIds.includes(pkg.id)}
                          onSuccess={handlePurchaseSuccess}
                          variant={isPopular ? "popular" : "default"}
                        />
                      </div>
                    </div>
                  </Tilt3D>
                </StaggerItem>
              );
            })}
          </Stagger>

          <FadeIn className="max-w-3xl mx-auto mt-12">
            <div className="rounded-2xl border border-border bg-card p-6 text-sm leading-relaxed text-muted-foreground">
              <strong className="text-foreground">Changed your mind?</strong> Unopened starter
              kits can be returned within 7 days of delivery, and unsold, unopened, resalable
              products can be returned under our buy-back terms within 30 days. Bonuses already
              paid on a refunded purchase are reversed. See our{" "}
              <Link to="/refund-policy" className="text-primary underline underline-offset-2">
                Cancellation, Return &amp; Refund Policy
              </Link>{" "}
              and{" "}
              <Link to="/shipping-and-cancellation-policy" className="text-primary underline underline-offset-2">
                Shipping &amp; Cancellation Policy
              </Link>
              .
            </div>
          </FadeIn>
        </div>
      </section>

      {packages.length > 0 && (
        <section className="py-32 bg-secondary/30 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
          <div className="container mx-auto px-4 relative">
            <FadeIn className="max-w-3xl mx-auto text-center mb-16">
              <span className="text-primary font-semibold uppercase tracking-wider text-xs mb-4 block">— Quick Comparison</span>
              <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">Kits &amp; <span className="text-gradient">fixed bonuses</span></h2>
              <p className="text-muted-foreground mt-4">
                All amounts below are the fixed PKR bonuses configured for each kit. They apply
                only when the related product sale is completed and verified.
              </p>
            </FadeIn>

            <FadeIn className="max-w-4xl mx-auto bg-card rounded-3xl border border-border overflow-hidden shadow-elegant">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gradient-primary text-primary-foreground">
                    <tr>
                      <th className="px-4 py-4 text-left font-display font-semibold">Starter Kit</th>
                      <th className="px-4 py-4 text-center font-display font-semibold">Kit Price</th>
                      <th className="px-4 py-4 text-center font-display font-semibold">Level 1 Bonus</th>
                      <th className="px-4 py-4 text-center font-display font-semibold">Level 2 Bonus</th>
                      <th className="px-4 py-4 text-center font-display font-semibold">Level 3 Bonus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {packages.map((pkg) => (
                      <tr key={pkg.id} className="hover:bg-secondary/50 transition-colors">
                        <td className="px-4 py-4 font-medium">{pkg.name}</td>
                        <td className="px-4 py-4 text-center">{pkg.investment_amount.toLocaleString()} PKR</td>
                        <td className="px-4 py-4 text-center"><span className="inline-block bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full text-sm">{pkg.level1_bonus.toLocaleString()} PKR</span></td>
                        <td className="px-4 py-4 text-center"><span className="inline-block bg-accent/10 text-accent font-semibold px-3 py-1 rounded-full text-sm">{pkg.level2_bonus.toLocaleString()} PKR</span></td>
                        <td className="px-4 py-4 text-center"><span className="inline-block bg-secondary text-foreground font-semibold px-3 py-1 rounded-full text-sm">{pkg.level3_bonus > 0 ? `${pkg.level3_bonus.toLocaleString()} PKR` : "—"}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </FadeIn>

            <FadeIn className="max-w-4xl mx-auto mt-8">
              <EarningsDisclaimer />
            </FadeIn>
          </div>
        </section>
      )}
    </Layout>
  );
};

export default Packages;
