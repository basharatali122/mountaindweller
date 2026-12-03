import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/Layout";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { EarningsDisclaimer } from "@/components/legal/EarningsDisclaimer";
import { Mountain, ArrowRight, TrendingUp, Users, Award, ShoppingBag } from "lucide-react";
import { FadeIn, Stagger, StaggerItem, AuroraBackground, Tilt3D } from "@/components/anim/Primitives";
import { usePageMeta } from "@/hooks/usePageMeta";

const ranks = [
  { rank: "Level 1", members: 1, title: "MD Starter" },
  { rank: "Level 2", members: 10, title: "MD Explorer" },
  { rank: "Level 3", members: 25, title: "MD Builder" },
  { rank: "Level 4", members: 50, title: "MD Leader" },
  { rank: "Level 5", members: 100, title: "MD Mentor" },
  { rank: "Level 6", members: 250, title: "MD Director" },
  { rank: "Level 7", members: 500, title: "MD Ambassador" },
];

interface KitBonusRow {
  id: string;
  name: string;
  investment_amount: number;
  level1_bonus: number;
  level2_bonus: number;
  level3_bonus: number;
}

const BusinessPlan = () => {
  usePageMeta({
    title: "Business Plan | Mountain Dweller",
    description:
      "How the Mountain Dweller distributor plan works: ranks, fixed PKR referral bonuses on product sales, and buy-back terms. No income is guaranteed.",
    path: "/business-plan",
  });

  const [kits, setKits] = useState<KitBonusRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("packages")
        .select("id, name, investment_amount, level1_bonus, level2_bonus, level3_bonus")
        .eq("is_active", true)
        .order("investment_amount", { ascending: true });
      if (!cancelled && data) setKits(data as KitBonusRow[]);
    })();
    return () => { cancelled = true; };
  }, []);

  const level1Values = kits.map((k) => k.level1_bonus).filter((v) => v > 0);
  const level1Range = level1Values.length
    ? `Rs. ${Math.min(...level1Values).toLocaleString()}–${Math.max(...level1Values).toLocaleString()}`
    : "Fixed PKR amounts";

  return (
    <Layout>
      <section className="relative pt-36 pb-24 overflow-hidden bg-gradient-hero">
        <AuroraBackground />
        <div className="container mx-auto px-4 relative z-10">
          <FadeIn className="max-w-3xl mx-auto text-center">
            <span className="inline-flex items-center gap-2 glass rounded-full px-4 py-2 mb-6 text-sm">
              <TrendingUp className="w-4 h-4 text-primary" /> Business Plan
            </span>
            <h1 className="font-display text-5xl md:text-7xl font-bold tracking-tight mb-6">
              How distributor <span className="text-gradient">bonuses work.</span>
            </h1>
            <p className="text-muted-foreground text-lg">
              Mountain Dweller distributors earn fixed bonuses when customers buy our products.
              This page explains the ranks and the exact bonus amounts — based on product sales,
              not on recruitment alone.
            </p>
            <EarningsDisclaimer className="mt-8 text-left" />
          </FadeIn>
        </div>
      </section>

      <section className="py-32">
        <div className="container mx-auto px-4">
          <FadeIn className="max-w-3xl mx-auto text-center mb-20">
            <span className="text-primary font-semibold uppercase tracking-wider text-xs mb-4 block">— Levels & Ranks</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">Distributor <span className="text-gradient">ranks.</span></h2>
            <p className="text-muted-foreground text-lg">Ranks reflect the size of your active customer and distributor team. A higher rank does not by itself create income — bonuses come from product sales.</p>
          </FadeIn>

          <Stagger className="max-w-4xl mx-auto space-y-6">
            {ranks.map((item, index) => (
              <StaggerItem key={index}>
                <div className={`group relative flex items-center gap-6 p-6 rounded-3xl bg-card border border-border hover-lift overflow-hidden ${index === ranks.length - 1 ? "bg-gradient-primary text-primary-foreground border-transparent shadow-glow" : ""}`}>
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 font-display text-2xl font-bold ${index === ranks.length - 1 ? "bg-white/20 text-white" : "bg-gradient-primary text-white shadow-glow"}`}>
                    {index + 1}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-display text-xl font-bold">{item.title}</h3>
                    <p className={`text-sm ${index === ranks.length - 1 ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                      {item.members} LC (team count)
                    </p>
                  </div>
                  {index === 0 ? <Users className="w-6 h-6 opacity-50" /> : index === ranks.length - 1 ? <Award className="w-6 h-6" /> : <TrendingUp className="w-6 h-6 opacity-50" />}
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="py-32 bg-secondary/30 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
        <div className="container mx-auto px-4 relative">
          <FadeIn className="max-w-3xl mx-auto text-center mb-20">
            <span className="text-primary font-semibold uppercase tracking-wider text-xs mb-4 block">— Bonus Structure</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">Fixed bonuses on <span className="text-gradient">product sales.</span></h2>
            <p className="text-muted-foreground text-lg">
              Bonuses are fixed PKR amounts configured per starter kit — not percentages of an
              investment. They are paid only when the related product sale is completed and verified.
            </p>
          </FadeIn>

          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto mb-12">
            {[
              {
                icon: ShoppingBag,
                title: "Direct referral bonus",
                desc: "When a customer you personally referred buys a starter kit, you receive that kit's fixed Level 1 bonus. The amount depends on the kit purchased (see the table below).",
                value: level1Range,
                grad: "from-primary to-primary-glow",
              },
              {
                icon: Users,
                title: "Product order bonus",
                desc: "When a customer you referred places a product order, you receive a flat bonus for that order after the payment is verified.",
                value: "Rs. 500 / order",
                grad: "from-accent to-primary-glow",
              },
            ].map((c, i) => (
              <FadeIn key={c.title} delay={i * 0.15}>
                <Tilt3D>
                  <div className="bg-card rounded-3xl p-10 border border-border h-full hover-lift">
                    <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${c.grad} flex items-center justify-center mb-6 shadow-glow`}>
                      <c.icon className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-display text-2xl font-bold mb-3">{c.title}</h3>
                    <p className="text-muted-foreground mb-6">{c.desc}</p>
                    <div className="font-display text-4xl font-bold text-gradient">{c.value}</div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Bonuses depend on genuine product sales. No income is guaranteed.
                    </p>
                  </div>
                </Tilt3D>
              </FadeIn>
            ))}
          </div>

          <FadeIn className="max-w-4xl mx-auto bg-card rounded-3xl border border-border overflow-hidden shadow-elegant">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gradient-primary text-primary-foreground">
                  <tr>
                    <th className="px-6 py-4 text-left font-display font-semibold">Starter Kit</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Kit Price</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Level 1 Bonus</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Level 2 Bonus</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Level 3 Bonus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {kits.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-6 text-center text-muted-foreground text-sm">
                        Kit bonus amounts are loaded from our current price list. If this table does
                        not load, please see the <Link to="/packages" className="text-primary underline underline-offset-2">starter kits page</Link>.
                      </td>
                    </tr>
                  ) : (
                    kits.map((kit) => (
                      <tr key={kit.id} className="hover:bg-secondary/50 transition-colors">
                        <td className="px-6 py-4 font-medium">{kit.name}</td>
                        <td className="px-6 py-4 text-center">{kit.investment_amount.toLocaleString()} PKR</td>
                        <td className="px-6 py-4 text-center"><span className="inline-block bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full text-sm">{kit.level1_bonus.toLocaleString()} PKR</span></td>
                        <td className="px-6 py-4 text-center"><span className="inline-block bg-accent/10 text-accent font-semibold px-3 py-1 rounded-full text-sm">{kit.level2_bonus.toLocaleString()} PKR</span></td>
                        <td className="px-6 py-4 text-center"><span className="inline-block bg-secondary text-foreground font-semibold px-3 py-1 rounded-full text-sm">{kit.level3_bonus > 0 ? `${kit.level3_bonus.toLocaleString()} PKR` : "—"}</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </FadeIn>

          <FadeIn className="max-w-4xl mx-auto mt-12">
            <div className="bg-card rounded-3xl border border-border p-8 md:p-10 shadow-elegant">
              <h3 className="font-display text-2xl md:text-3xl font-bold mb-2">How bonuses are distributed</h3>
              <p className="text-muted-foreground mb-6">
                When a verified product sale happens in your team, the fixed bonus configured for
                that kit or order is credited to the relevant distributor wallet. Bonuses are
                reversed if the underlying purchase is later refunded.
              </p>

              <div className="grid md:grid-cols-3 gap-4 mb-8">
                <div className="rounded-2xl border border-border p-5 bg-secondary/30">
                  <div className="text-xs font-semibold text-primary uppercase tracking-wider mb-2">Level 1 — Direct</div>
                  <p className="font-display text-3xl font-bold mb-1">Fixed PKR</p>
                  <p className="text-sm text-muted-foreground">Paid to the distributor who personally referred the customer, at the kit's Level 1 amount in the table above.</p>
                </div>
                <div className="rounded-2xl border border-border p-5 bg-secondary/30">
                  <div className="text-xs font-semibold text-accent uppercase tracking-wider mb-2">Level 2 — Indirect</div>
                  <p className="font-display text-3xl font-bold mb-1">Fixed PKR</p>
                  <p className="text-sm text-muted-foreground">Paid to the Level 1 distributor's referrer at the kit's Level 2 amount, where configured.</p>
                </div>
                <div className="rounded-2xl border border-border p-5 bg-secondary/30">
                  <div className="text-xs font-semibold text-gold uppercase tracking-wider mb-2">Level 3 — Network</div>
                  <p className="font-display text-3xl font-bold mb-1">Fixed PKR</p>
                  <p className="text-sm text-muted-foreground">Paid one level further up at the kit's Level 3 amount, where configured.</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <h4 className="font-display text-lg font-bold mb-2">1. Starter kit purchases</h4>
                  <p className="text-sm text-muted-foreground">When a referred customer buys a starter kit (a bundle of products), the kit's configured Level 1, Level 2 and Level 3 fixed bonuses are credited to the upline distributors after the payment is verified.</p>
                </div>
                <div>
                  <h4 className="font-display text-lg font-bold mb-2">2. Product orders</h4>
                  <p className="text-sm text-muted-foreground">Every completed product order placed by a referred customer generates a flat <span className="font-semibold text-primary">500 PKR</span> bonus for the direct referrer, credited after the order payment is verified.</p>
                </div>
                <div>
                  <h4 className="font-display text-lg font-bold mb-2">3. Refunds reverse bonuses</h4>
                  <p className="text-sm text-muted-foreground">If a purchase is refunded or charged back, the bonuses paid on that purchase are reversed. Distributors may return unsold, unopened products under our buy-back terms — see the <Link to="/refund-policy" className="text-primary underline underline-offset-2">refund policy</Link>.</p>
                </div>
              </div>

              <EarningsDisclaimer className="mt-6" />
            </div>
          </FadeIn>
        </div>
      </section>

      <section className="py-32 relative overflow-hidden">
        <div className="container mx-auto px-4">
          <FadeIn>
            <div className="relative max-w-5xl mx-auto rounded-[2.5rem] overflow-hidden bg-mountain text-mountain-foreground p-12 md:p-20 text-center">
              <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
              <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[40rem] h-[40rem] rounded-full bg-primary/30 blur-3xl animate-blob" />
              <div className="relative">
                <Mountain className="w-12 h-12 text-primary-glow mx-auto mb-6 animate-float" />
                <h2 className="font-display text-4xl md:text-6xl font-bold mb-6 tracking-tight">
                  Interested in becoming a <span className="text-gradient">distributor?</span>
                </h2>
                <p className="text-mountain-foreground/70 text-lg mb-6 max-w-xl mx-auto">
                  Compare the starter kits, see exactly which products each kit includes, and talk
                  to our team before you decide.
                </p>
                <EarningsDisclaimer dark className="max-w-xl mx-auto mb-10 text-left" />
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground shadow-glow h-14 px-8 group">
                    <Link to="/packages">View Starter Kits <ArrowRight className="ml-1 w-5 h-5 group-hover:translate-x-1 transition-transform" /></Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="rounded-full h-14 px-8 bg-white/5 border-white/20 text-mountain-foreground hover:bg-white/10">
                    <Link to="/contact">Contact us</Link>
                  </Button>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>
    </Layout>
  );
};

export default BusinessPlan;
