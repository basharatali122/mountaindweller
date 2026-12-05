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
  description: string | null;
  price_pkr: number;
  products: string[];
  // Bonus/LC figures are member-only data: they stay null for logged-out
  // visitors and are fetched only when a session exists. The public query
  // reads the packages_public view, which does not contain bonus columns,
  // and the database revokes anon access to the packages table itself.
  level1_bonus: number | null;
  level2_bonus: number | null;
  lc_value: number | null;
}

const packageIcons: Record<string, typeof Package> = {
  "10K Plan": Package,
  "15K Plan": Star,
  "30K Plan": Crown,
  "50K Plan": Gem,
  "100K Plan": Crown,
};

const Packages = () => {
  usePageMeta({
    title: "Starter Kits & Distributor Packages | Mountain Dweller",
    description:
      "Mountain Dweller product starter kits in Pakistan: products included in every kit, kit prices in PKR and buy-back terms. Full distributor plan details are available to registered members.",
    path: "/packages",
  });

  const [user, setUser] = useState<User | null>(null);
  const [packages, setPackages] = useState<PackageData[]>([]);
  const [bonusById, setBonusById] = useState<Record<string, {
    level1_bonus: number; level2_bonus: number; lc_value: number;
  }>>({});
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
    if (user) { fetchUserData(); fetchBonuses(); }
    else {
      setWalletBalance(0);
      setPurchasedPackageIds([]);
      // Drop any member-only bonus data the moment the session ends.
      setBonusById({});
    }
  }, [user]);

  // Public query: kit identity, price and contents only, via the
  // packages_public view + package_products. Bonus columns are not part of
  // the view, so anonymous clients can never receive them.
  const fetchPackages = async () => {
    try {
      const [pkgRes, contentsRes] = await Promise.all([
        supabase
          .from("packages_public")
          .select("id, name, description, price_pkr, sort_order")
          .order("sort_order", { ascending: true }),
        supabase
          .from("package_products")
          .select("package_id, quantity, products(name)"),
      ]);
      if (pkgRes.error) throw pkgRes.error;

      const contentsByPackage: Record<string, string[]> = {};
      (contentsRes.data || []).forEach((row) => {
        const product = row.products as { name: string } | null;
        if (!product?.name) return;
        const label = row.quantity > 1 ? `${product.name} × ${row.quantity}` : product.name;
        contentsByPackage[row.package_id] = [...(contentsByPackage[row.package_id] || []), label];
      });

      const mapped: PackageData[] = (pkgRes.data || []).map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        description: pkg.description,
        price_pkr: pkg.price_pkr,
        products: contentsByPackage[pkg.id] || [],
        level1_bonus: null,
        level2_bonus: null,
        lc_value: null,
      }));
      setPackages(mapped);
    } catch (err) {
      console.error("Error fetching packages:", err);
    } finally { setIsLoading(false); }
  };

  // Member-only query: bonus amounts and LC values, fetched only with a
  // live session and merged into the already-loaded public kit data.
  const fetchBonuses = async () => {
    try {
      const { data, error } = await supabase
        .from("packages")
        .select("id, level1_bonus, level2_bonus, lc_value")
        .eq("is_active", true);
      if (error) throw error;
      const byId: typeof bonusById = {};
      (data || []).forEach((b) => {
        byId[b.id] = {
          level1_bonus: b.level1_bonus ?? 0,
          level2_bonus: b.level2_bonus ?? 0,
          lc_value: b.lc_value ?? 0,
        };
      });
      setBonusById(byId);
    } catch (err) {
      console.error("Error fetching package bonuses:", err);
    }
  };

  const fetchUserData = async () => {
    if (!user) return;
    try {
      const [walletRes, ordersRes] = await Promise.all([
        supabase.from("wallets").select("balance").eq("user_id", user.id).maybeSingle(),
        supabase
          .from("orders")
          .select("package_id")
          .eq("user_id", user.id)
          .eq("payment_status", "paid")
          .not("package_id", "is", null),
      ]);
      setWalletBalance(walletRes.data?.balance || 0);
      const ids = (ordersRes.data || [])
        .map((o) => o.package_id)
        .filter((id): id is string => !!id);
      setPurchasedPackageIds([...new Set(ids)]);
    } catch (err) {
      console.error("Error fetching user data:", err);
    }
  };

  const handlePurchaseSuccess = () => fetchUserData();

  // Public kit data merged with member-only bonuses (empty for visitors).
  const displayPackages: PackageData[] = packages.map((p) => {
    const b = user ? bonusById[p.id] : undefined;
    return b ? { ...p, ...b } : p;
  });
  const bonusesLoaded = !!user && Object.keys(bonusById).length > 0;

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
              account. The products included in every kit and its price are listed on its card.
              {user
                ? " Your member view below also shows the fixed joining bonuses and LC that apply to each kit."
                : " Full distributor plan details are available to registered members after login."}
            </p>
            {user && <EarningsDisclaimer className="mt-8 text-left" />}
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
          <Stagger className="grid md:grid-cols-2 xl:grid-cols-3 gap-6 max-w-7xl mx-auto">
            {displayPackages.map((pkg, index) => {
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
                          {pkg.description || "Product starter kit + distributor account"}
                        </p>
                      </div>

                      <div className="text-center mb-6">
                        <div className={`text-xs uppercase tracking-wider mb-2 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Kit Price</div>
                        <div className="font-display text-4xl font-bold">
                          {pkg.price_pkr.toLocaleString()}<span className="text-lg ml-1">PKR</span>
                        </div>
                      </div>

                      <div className="mb-6">
                        <div className={`text-xs uppercase tracking-wider mb-3 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Products Included</div>
                        {pkg.products.length > 0 ? (
                          <ul className="space-y-2">
                            {pkg.products.map((item, ii) => (
                              <li key={ii} className="flex items-start gap-2 text-sm">
                                <CheckCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isPopular ? "text-white" : "text-primary"}`} />
                                <span className={isPopular ? "text-primary-foreground/90" : "text-muted-foreground"}>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className={`text-sm ${isPopular ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                            Product bundle for this kit is being finalized. The full contents are
                            shown before you pay.
                          </p>
                        )}
                      </div>

                      {user && bonusesLoaded ? (
                        <div className={`rounded-2xl p-5 mb-6 ${isPopular ? "bg-white/10" : "bg-secondary"}`}>
                          <div className={`text-xs uppercase tracking-wider mb-2 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Joining Bonuses &amp; LC</div>
                          <div className={`text-sm space-y-1 ${isPopular ? "text-white" : ""}`}>
                            <p>When a member you sponsored buys this kit:</p>
                            <p className="font-display text-lg font-bold">
                              Level 1: {(pkg.level1_bonus ?? 0).toLocaleString()} PKR
                            </p>
                            {(pkg.level2_bonus ?? 0) > 0 && (
                              <p className={`font-display text-base font-medium ${isPopular ? "text-white/80" : "text-muted-foreground"}`}>
                                Level 2: {(pkg.level2_bonus ?? 0).toLocaleString()} PKR
                              </p>
                            )}
                            {(pkg.lc_value ?? 0) > 0 && (
                              <p className={`font-display text-base font-medium ${isPopular ? "text-white/80" : "text-muted-foreground"}`}>
                                LC earned: {pkg.lc_value} (you and your sponsor)
                              </p>
                            )}
                            <p className={`text-xs pt-1 ${isPopular ? "text-white/70" : "text-muted-foreground"}`}>
                              Bonuses are credited after the related payment is verified. Bonuses
                              depend on genuine product sales. No income is guaranteed.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className={`rounded-2xl p-5 mb-6 ${isPopular ? "bg-white/10" : "bg-secondary"}`}>
                          <div className={`text-xs uppercase tracking-wider mb-2 ${isPopular ? "text-primary-foreground/70" : "text-muted-foreground"}`}>Distributor Plan</div>
                          <p className={`text-sm leading-relaxed ${isPopular ? "text-white/90" : "text-muted-foreground"}`}>
                            Distributor plan details for this kit are available to registered
                            members. Create a free account or log in to view the full plan before
                            you decide.
                          </p>
                          <div className="flex flex-wrap gap-2 mt-3">
                            <Link
                              to="/auth?next=/packages"
                              className={`text-xs font-semibold px-3 py-1.5 rounded-full ${isPopular ? "bg-white text-primary" : "bg-primary text-primary-foreground"}`}
                            >
                              Log in
                            </Link>
                            <Link
                              to="/auth?tab=signup&next=/business-plan"
                              className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${isPopular ? "border-white/40 text-white" : "border-border text-foreground"}`}
                            >
                              Become a Distributor
                            </Link>
                          </div>
                        </div>
                      )}

                      <div className="mt-auto">
                        <PurchasePackageDialog
                          packageId={pkg.id}
                          packageName={pkg.name}
                          pricePkr={pkg.price_pkr}
                          level1Bonus={pkg.level1_bonus ?? 0}
                          level2Bonus={pkg.level2_bonus ?? 0}
                          lcValue={pkg.lc_value ?? 0}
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
              <strong className="text-foreground">Changed your mind?</strong> Joining can be
              cancelled for a full refund within 7 days, and unsold, unopened, resalable kit
              products can be returned under our buy-back terms within 30 days (less any bonuses
              already paid on that purchase). See our{" "}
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
    </Layout>
  );
};

export default Packages;
