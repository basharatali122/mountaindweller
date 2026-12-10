import { useEffect, useState } from "react";
import { Layout } from "@/components/layout/Layout";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { EarningsDisclaimer } from "@/components/legal/EarningsDisclaimer";
import { Mountain, ArrowRight, TrendingUp, Users, Award, ShoppingBag, Layers, Wallet } from "lucide-react";
import { FadeIn, Stagger, StaggerItem, AuroraBackground, Tilt3D } from "@/components/anim/Primitives";
import { usePageMeta } from "@/hooks/usePageMeta";

interface KitRow {
  id: string;
  name: string;
  price_pkr: number;
  level1_bonus: number;
  level2_bonus: number;
  lc_value: number;
}

interface RankRow {
  id: string;
  name: string;
  sort_order: number;
  lc_required: number;
  direct_bonus_pct: number;
  passive_pct: number;
  requirements: string;
}

const BusinessPlan = () => {
  usePageMeta({
    title: "Business Plan | Mountain Dweller",
    description:
      "How the Mountain Dweller distributor plan works: joining kits, fixed PKR bonuses, LC, ranks and passive income rules. No income is guaranteed.",
    path: "/business-plan",
  });

  const [kits, setKits] = useState<KitRow[]>([]);
  const [ranks, setRanks] = useState<RankRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [kitRes, rankRes, reqRes] = await Promise.all([
        supabase
          .from("packages")
          .select("id, name, price_pkr, level1_bonus, level2_bonus, lc_value")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("ranks")
          .select("id, name, sort_order, lc_required, direct_bonus_pct, passive_pct")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("rank_requirements")
          .select("rank_id, min_count, required_rank_id"),
      ]);
      if (cancelled) return;
      if (kitRes.data) setKits(kitRes.data as KitRow[]);
      if (rankRes.data) {
        const nameById = new Map(rankRes.data.map((r) => [r.id, r.name]));
        const reqByRank = new Map<string, string[]>();
        (reqRes.data || []).forEach((req) => {
          const label = `${req.min_count} × ${nameById.get(req.required_rank_id) || "rank"}`;
          reqByRank.set(req.rank_id, [...(reqByRank.get(req.rank_id) || []), label]);
        });
        setRanks(rankRes.data.map((r) => ({
          ...r,
          requirements: (reqByRank.get(r.id) || []).join(", ") || "—",
        })));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const level1Values = kits.map((k) => k.level1_bonus).filter((v) => v > 0);
  const level1Range = level1Values.length
    ? `Rs. ${Math.min(...level1Values).toLocaleString()}–${Math.max(...level1Values).toLocaleString()}`
    : "Fixed PKR amounts";
  const directRange = ranks.length
    ? `${Math.min(...ranks.map((r) => r.direct_bonus_pct))}–${Math.max(...ranks.map((r) => r.direct_bonus_pct))}%`
    : "Rank %";
  const passiveRange = ranks.length
    ? `${Math.max(...ranks.map((r) => r.passive_pct))}% max`
    : "Rank %";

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
              Mountain Dweller distributors earn bonuses from real product sales: fixed joining
              bonuses, a rank-based Direct Bonus on product orders, and Passive income on team
              product volume. This page shows the exact current rules and amounts.
            </p>
            <EarningsDisclaimer className="mt-8 text-left" />
          </FadeIn>
        </div>
      </section>

      <section className="py-32">
        <div className="container mx-auto px-4">
          <FadeIn className="max-w-3xl mx-auto text-center mb-20">
            <span className="text-primary font-semibold uppercase tracking-wider text-xs mb-4 block">— Ranks &amp; LC</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">Distributor <span className="text-gradient">ranks.</span></h2>
            <p className="text-muted-foreground text-lg">
              Your rank is set by your LC (earned from new members, joining kits and product
              orders) together with your team's rank structure. A higher rank raises your
              Direct and Passive percentages — it does not by itself create income.
            </p>
          </FadeIn>

          <Stagger className="max-w-4xl mx-auto space-y-6">
            {ranks.map((item, index) => (
              <StaggerItem key={item.id}>
                <div className={`group relative flex items-center gap-6 p-6 rounded-3xl bg-card border border-border hover-lift overflow-hidden ${index === ranks.length - 1 ? "bg-gradient-primary text-primary-foreground border-transparent shadow-glow" : ""}`}>
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 font-display text-2xl font-bold ${index === ranks.length - 1 ? "bg-white/20 text-white" : "bg-gradient-primary text-white shadow-glow"}`}>
                    {item.sort_order}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-display text-xl font-bold">{item.name}</h3>
                    <p className={`text-sm ${index === ranks.length - 1 ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                      {item.lc_required.toLocaleString()} LC · Direct {item.direct_bonus_pct}% · Passive {item.passive_pct}%
                      {item.requirements !== "—" ? ` · Team: ${item.requirements}` : ""}
                    </p>
                  </div>
                  {index === 0 ? <Users className="w-6 h-6 opacity-50" /> : index === ranks.length - 1 ? <Award className="w-6 h-6" /> : <TrendingUp className="w-6 h-6 opacity-50" />}
                </div>
              </StaggerItem>
            ))}
          </Stagger>

          <FadeIn className="max-w-4xl mx-auto mt-10">
            <div className="rounded-2xl border border-border bg-card p-6 text-sm leading-relaxed text-muted-foreground">
              <strong className="text-foreground">How LC works:</strong> LC is earned two
              ways. First, every new member who joins through your referral earns you 1 LC.
              Second, a joining kit earns LC equal to its LC value for the buyer and for
              their sponsor (for example the 10K kit earns 1 LC; the 100K kit earns 10 LC),
              and product orders earn LC from their order value. Both kinds of LC add
              together toward your rank — 10 LC makes you MD Starter. Your dashboard always
              shows your LC, your current rank and what you need for the next rank. Ranks
              are reviewed monthly — keeping your rank means maintaining your LC activity
              and team structure.
            </div>
          </FadeIn>
        </div>
      </section>

      <section className="py-32 bg-secondary/30 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
        <div className="container mx-auto px-4 relative">
          <FadeIn className="max-w-3xl mx-auto text-center mb-20">
            <span className="text-primary font-semibold uppercase tracking-wider text-xs mb-4 block">— Bonus Structure</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">Three ways bonuses <span className="text-gradient">are earned.</span></h2>
            <p className="text-muted-foreground text-lg">
              Every bonus below is paid only on a completed, verified product sale. If a purchase
              is refunded, the bonuses paid on it are reversed.
            </p>
          </FadeIn>

          <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto mb-12">
            {[
              {
                icon: ShoppingBag,
                title: "Joining bonus (fixed)",
                desc: "When a member you sponsored buys a joining kit, you receive that kit's fixed Level 1 bonus, and your sponsor receives the Level 2 bonus. Exact amounts are in the kit table below.",
                value: level1Range,
                grad: "from-primary to-primary-glow",
              },
              {
                icon: Users,
                title: "Direct Bonus (rank %)",
                desc: "When a member you directly sponsored places a product order, you receive your rank's Direct Bonus percentage of that order after payment is verified.",
                value: directRange,
                grad: "from-accent to-primary-glow",
              },
              {
                icon: Layers,
                title: "Passive income (rank %)",
                desc: "Ranks from MD Explore upward earn a monthly Passive percentage on product-order volume in their downline team (Levels 2–5), credited after the period closes.",
                value: passiveRange,
                grad: "from-primary-glow to-accent",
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
                    <th className="px-6 py-4 text-left font-display font-semibold">Joining Kit</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Kit Price</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Level 1 Bonus</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">Level 2 Bonus</th>
                    <th className="px-6 py-4 text-center font-display font-semibold">LC Earned</th>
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
                        <td className="px-6 py-4 text-center">{kit.price_pkr.toLocaleString()} PKR</td>
                        <td className="px-6 py-4 text-center"><span className="inline-block bg-primary/10 text-primary font-semibold px-3 py-1 rounded-full text-sm">{kit.level1_bonus.toLocaleString()} PKR</span></td>
                        <td className="px-6 py-4 text-center"><span className="inline-block bg-accent/10 text-accent font-semibold px-3 py-1 rounded-full text-sm">{kit.level2_bonus.toLocaleString()} PKR</span></td>
                        <td className="px-6 py-4 text-center"><span className="inline-block bg-secondary text-foreground font-semibold px-3 py-1 rounded-full text-sm">{kit.lc_value} LC</span></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </FadeIn>

          <FadeIn className="max-w-4xl mx-auto mt-12">
            <div className="bg-card rounded-3xl border border-border p-8 md:p-10 shadow-elegant">
              <h3 className="font-display text-2xl md:text-3xl font-bold mb-2">Joining, refunds and withdrawals</h3>
              <p className="text-muted-foreground mb-6">
                Creating an account is free. You pay only when you choose a kit, and the full kit
                contents, bonuses and terms are shown before payment. You must be 18 or older,
                and a CNIC is required before your first withdrawal.
              </p>

              <div className="space-y-4">
                <div>
                  <h4 className="font-display text-lg font-bold mb-2">Cooling-off and buy-back</h4>
                  <p className="text-sm text-muted-foreground">Within 7 days of joining you may cancel for a full refund of the kit price. Within 30 days, resalable unopened kit products are bought back at the price paid, less any bonuses already paid on that purchase. See the <Link to="/refund-policy" className="text-primary underline underline-offset-2">refund policy</Link>.</p>
                </div>
                <div>
                  <h4 className="font-display text-lg font-bold mb-2">Wallet and withdrawals</h4>
                  <p className="text-sm text-muted-foreground">Bonuses are credited to your MountainDweller wallet after the related payment is verified. The minimum withdrawal is Rs. 1,000, bonuses become withdrawable 24 hours after credit, and withdrawals are paid to a bank account in your own name.</p>
                </div>
                <div>
                  <h4 className="font-display text-lg font-bold mb-2">Rank maintenance</h4>
                  <p className="text-sm text-muted-foreground">Ranks are reviewed monthly. If your LC activity and team structure are not maintained, your rank can move down by one step per review. Your dashboard shows your progress at all times.</p>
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
                  Ready to choose your <span className="text-gradient">starter kit?</span>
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
