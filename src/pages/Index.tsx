import { Layout } from "@/components/layout/Layout";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  ShoppingBag,
  ShieldCheck,
  Leaf,
  Truck,
  CreditCard,
  MessageCircle,
  BadgeCheck,
  MapPin,
  RotateCcw,
  Loader2,
  Sparkles,
} from "lucide-react";
import { motion, useScroll, useTransform, useSpring } from "framer-motion";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { FadeIn, Stagger, StaggerItem, Tilt3D, AuroraBackground, Parallax } from "@/components/anim/Primitives";
import { Marquee } from "@/components/anim/Marquee";
import { Counter } from "@/components/anim/Counter";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePageMeta } from "@/hooks/usePageMeta";
import { supabase } from "@/integrations/supabase/client";
import { ProductCard } from "@/components/products/ProductCard";
import { getProductImage, type Product } from "@/lib/productImages";
import { SITE } from "@/lib/site";

const Hero3D = lazy(() => import("@/components/anim/Hero3D").then(m => ({ default: m.Hero3D })));

// Verifiable stats only: 9 bundled product photos, skin + hair ranges,
// 7-day return window (Refund Policy), SECP registration (UIN 0346050).
const stats: { value?: number; suffix?: string; text?: string; label: string }[] = [
  { value: 9, suffix: "+", label: "Products" },
  { value: 2, label: "Skin & Hair Ranges" },
  { value: 7, suffix: "-Day", label: "Return Window" },
  { text: "SECP", label: "Registered Company" },
];

const features = [
  { icon: Leaf, title: "Premium Ingredients", desc: "Carefully selected skincare and hair care formulations made for Pakistani skin and climate.", color: "from-primary to-primary-glow" },
  { icon: ShieldCheck, title: "Quality Tested", desc: "Every batch is quality checked before it is packed and sent to your door.", color: "from-accent to-primary" },
  { icon: ShoppingBag, title: "Easy Ordering", desc: "Add products to your cart and check out in minutes, right from your phone.", color: "from-sky to-primary-glow" },
  { icon: Truck, title: "Pakistan-wide Delivery", desc: "Orders delivered across Pakistan through trusted courier partners, normally within 3–7 working days.", color: "from-gold to-accent" },
  { icon: CreditCard, title: "Secure Payments", desc: "Pay safely by bank transfer or through our secure online checkout.", color: "from-primary-glow to-sky" },
  { icon: MessageCircle, title: "Real Customer Support", desc: `Talk to a real person on phone or WhatsApp at ${SITE.phoneDisplay}, Monday to Saturday.`, color: "from-accent to-gold" },
];

const steps = [
  { n: "01", title: "Browse products", desc: "Explore serums, sun protection, facials and hair care in our online store." },
  { n: "02", title: "Add to cart & checkout", desc: "Pick your products, add them to the cart and check out in a few taps." },
  { n: "03", title: "Pay & get delivery", desc: "Pay by bank transfer or secure online checkout and receive your order at your door." },
];

const trustItems = [
  {
    icon: BadgeCheck,
    title: "SECP Registered",
    desc: "MOUNTAINDWELLER (PRIVATE) LIMITED · UIN 0346050",
    href: "https://leap.secp.gov.pk/#/verify-company-info/0346050",
    linkText: "Verify registration",
    external: true,
  },
  {
    icon: MapPin,
    title: "Based in Kasur",
    desc: SITE.address,
  },
  {
    icon: MessageCircle,
    title: "Phone & WhatsApp Support",
    desc: `${SITE.phoneDisplay} · Mon–Sat, 10:00–18:00 (PKT)`,
    href: SITE.whatsappHref,
    linkText: "Chat on WhatsApp",
    external: true,
  },
  {
    icon: RotateCcw,
    title: "7-Day Returns",
    desc: "Damaged, wrong or expired item? We will make it right.",
    href: "/refund-policy",
    linkText: "Read refund policy",
  },
];

const Index = () => {
  const heroRef = useRef<HTMLElement>(null);
  const isMobile = useIsMobile();
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useSpring(useTransform(scrollYProgress, [0, 1], [0, isMobile ? 80 : 200]), { stiffness: 80, damping: 20 });
  const heroOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, isMobile ? 0.95 : 0.85]);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(false);

  usePageMeta({
    title: "Mountain Dweller | Premium Skincare Products in Pakistan",
    description:
      "Shop premium skincare and hair care products in Pakistan. Vitamin C serum, sun block SPF50, face wash, facials and more from Mountain Dweller, a SECP-registered Pakistani brand with delivery across Pakistan.",
    path: "/",
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("*")
          .eq("is_active", true)
          .order("created_at", { ascending: true })
          .limit(6);
        if (error) throw error;
        if (!cancelled) setProducts(data || []);
      } catch {
        if (!cancelled) setProductsError(true);
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Layout>
      {/* HERO with 3D scene */}
      <section ref={heroRef} className="relative min-h-screen pt-32 md:pt-40 pb-24 overflow-hidden bg-gradient-hero">
        <AuroraBackground />
        <div className="absolute inset-0 grid-bg opacity-40" />

        {/* 3D Canvas as ambient background */}
        <motion.div style={{ y: heroY, opacity: heroOpacity, scale: heroScale }} className="absolute inset-0 z-0">
          <Suspense fallback={null}>
            <Hero3D />
          </Suspense>
        </motion.div>

        <motion.div style={{ y: heroY, opacity: heroOpacity }} className="container mx-auto px-4 relative z-10 pointer-events-none">
          <div className="max-w-5xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="flex justify-center mb-8 pointer-events-auto"
            >
              <span className="inline-flex items-center gap-2 glass-strong rounded-full px-4 py-2 text-sm shadow-soft">
                <span className="relative flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" /><span className="relative inline-flex rounded-full h-2 w-2 bg-primary" /></span>
                <span className="text-foreground/80">SECP-registered Pakistani skincare brand</span>
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="font-display text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight mb-6 leading-[1.02]"
            >
              <span className="block text-white">Premium skincare.</span>
              <span className="block text-gradient animate-gradient bg-gradient-primary">Made for Pakistan.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.4 }}
              className="text-muted-foreground text-lg md:text-xl leading-relaxed mb-10 max-w-2xl mx-auto"
            >
              Quality-tested skincare and hair care, delivered to your door anywhere in Pakistan.
              Shop serums, sun protection, facials and everyday essentials.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.55 }}
              className="flex flex-col sm:flex-row gap-3 justify-center mb-20 pointer-events-auto"
            >
              <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow group h-14 px-8 text-base">
                <Link to="/products">Shop Products <ArrowRight className="ml-1 w-5 h-5 group-hover:translate-x-1 transition-transform" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full h-14 px-8 text-base glass-strong">
                <Link to="/contact">Contact Us</Link>
              </Button>
            </motion.div>
          </div>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10"
        >
          <div className="w-6 h-10 rounded-full border-2 border-foreground/30 flex items-start justify-center p-1.5">
            <motion.div
              animate={{ y: [0, 12, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              className="w-1 h-2 rounded-full bg-foreground/60"
            />
          </div>
        </motion.div>
      </section>

      {/* STATS BAR (floating glass) */}
      <section className="relative -mt-20 z-20 px-4">
        <div className="container mx-auto max-w-5xl">
          <Tilt3D>
            <div className="relative rounded-3xl glass-strong shadow-deep p-1 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-aurora opacity-20 animate-aurora" />
              <div className="relative grid grid-cols-2 md:grid-cols-4 gap-6 p-8 md:p-10 rounded-[1.4rem] bg-card/80 backdrop-blur-2xl">
                {stats.map((s, i) => (
                  <motion.div
                    key={s.label}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="text-center"
                  >
                    <div className="font-display text-4xl md:text-5xl font-bold text-gradient">
                      {s.value !== undefined ? <Counter to={s.value} suffix={s.suffix ?? ""} /> : s.text}
                    </div>
                    <div className="text-xs text-muted-foreground uppercase tracking-wider mt-2">{s.label}</div>
                  </motion.div>
                ))}
              </div>
            </div>
          </Tilt3D>
        </div>
      </section>

      {/* MARQUEE strip */}
      <section className="relative py-16">
        <Marquee>
          {["Vitamin C Serum", "✦", "Sun Block SPF50", "✦", "Face Wash", "✦", "Hair Care", "✦", "Facials", "✦", "Premium Skincare", "✦"].map((t, i) => (
            <span key={i} className="font-display text-3xl md:text-5xl font-bold text-foreground/20 hover:text-gradient transition-colors">
              {t}
            </span>
          ))}
        </Marquee>
      </section>

      {/* PRODUCTS */}
      <section className="relative py-24 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
        <div className="container mx-auto px-4 relative">
          <FadeIn className="max-w-3xl mx-auto text-center mb-16">
            <span className="inline-block text-primary font-semibold uppercase tracking-wider text-xs mb-4">— Our Products</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">
              Shop our <span className="text-gradient">bestsellers.</span>
            </h2>
            <p className="text-muted-foreground text-lg">Skincare and hair care essentials, ready to order with delivery across Pakistan.</p>
          </FadeIn>

          {productsLoading ? (
            <div className="flex justify-center items-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : productsError ? (
            <div className="text-center py-16 max-w-xl mx-auto">
              <ShoppingBag className="w-14 h-14 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-display text-xl font-bold mb-2">Products could not be loaded</h3>
              <p className="text-muted-foreground mb-6">Please refresh the page, or contact us and we will help you order.</p>
              <Button asChild className="rounded-full bg-gradient-primary text-primary-foreground shadow-glow">
                <Link to="/contact">Contact Us</Link>
              </Button>
            </div>
          ) : products.length === 0 ? (
            <div className="text-center py-16 max-w-xl mx-auto">
              <ShoppingBag className="w-14 h-14 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-display text-xl font-bold mb-2">Products coming soon</h3>
              <p className="text-muted-foreground mb-6">Our online catalog is being updated. Contact us to place an order today.</p>
              <Button asChild className="rounded-full bg-gradient-primary text-primary-foreground shadow-glow">
                <Link to="/contact">Contact Us</Link>
              </Button>
            </div>
          ) : (
            <>
              <Stagger className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                {products.map((product) => (
                  <StaggerItem key={product.id}>
                    <Tilt3D>
                      <ProductCard
                        id={product.id}
                        name={product.name}
                        price={product.price}
                        image={getProductImage(product)}
                        icon={Sparkles}
                        features={product.features || []}
                        description={product.description || ""}
                      />
                    </Tilt3D>
                  </StaggerItem>
                ))}
              </Stagger>
              <div className="text-center mt-12">
                <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow group h-14 px-8 text-base">
                  <Link to="/products">View all products <ArrowRight className="ml-1 w-5 h-5 group-hover:translate-x-1 transition-transform" /></Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* FEATURES with parallax */}
      <section className="relative py-32 overflow-hidden">
        <Parallax offset={80} className="absolute -top-40 right-0 w-[30rem] h-[30rem] rounded-full bg-primary/10 blur-3xl" >
          <div />
        </Parallax>
        <div className="container mx-auto px-4 relative">
          <FadeIn className="max-w-3xl mx-auto text-center mb-20">
            <span className="inline-block text-primary font-semibold uppercase tracking-wider text-xs mb-4">— Why Shop With Us</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">
              Skincare you can <span className="text-gradient">trust.</span>
            </h2>
            <p className="text-muted-foreground text-lg">Quality products, honest prices and support that actually answers.</p>
          </FadeIn>

          <Stagger className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <StaggerItem key={f.title}>
                <Tilt3D className="group h-full">
                  <div className="relative h-full rounded-3xl p-8 bg-card border border-border hover-lift overflow-hidden">
                    <div className={`absolute -top-20 -right-20 w-48 h-48 rounded-full bg-gradient-to-br ${f.color} opacity-10 blur-3xl group-hover:opacity-40 transition-opacity duration-500`} />
                    <motion.div
                      whileHover={{ rotate: [0, -8, 8, 0], scale: 1.1 }}
                      transition={{ duration: 0.6 }}
                      className={`relative w-14 h-14 rounded-2xl bg-gradient-to-br ${f.color} flex items-center justify-center mb-6 shadow-glow`}
                    >
                      <f.icon className="w-7 h-7 text-white" />
                    </motion.div>
                    <h3 className="font-display text-xl font-bold mb-3">{f.title}</h3>
                    <p className="text-muted-foreground leading-relaxed">{f.desc}</p>
                  </div>
                </Tilt3D>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* HOW IT WORKS - cinematic split */}
      <section className="relative py-32 overflow-hidden bg-gradient-mesh">
        <div className="container mx-auto px-4">
          <FadeIn className="max-w-3xl mx-auto text-center mb-20">
            <span className="inline-block text-primary font-semibold uppercase tracking-wider text-xs mb-4">— How It Works</span>
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight mb-6">
              Three steps to <span className="text-gradient">your order.</span>
            </h2>
          </FadeIn>

          <div className="grid md:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {steps.map((s, i) => (
              <motion.div
                key={s.n}
                initial={{ opacity: 0, y: 60 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.8, delay: i * 0.15, ease: [0.22, 1, 0.36, 1] }}
              >
                <Tilt3D>
                  <div className="relative rounded-3xl p-10 glass-strong border border-border/60 h-full overflow-hidden">
                    <div className="absolute -top-10 -right-6 font-display text-[10rem] font-bold leading-none text-primary/5 select-none">{s.n}</div>
                    <div className="relative">
                      <div className="font-display text-sm font-bold text-primary mb-4">STEP {s.n}</div>
                      <h3 className="font-display text-2xl font-bold mb-3">{s.title}</h3>
                      <p className="text-muted-foreground leading-relaxed">{s.desc}</p>
                    </div>
                  </div>
                </Tilt3D>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* TRUST STRIP */}
      <section className="relative py-24">
        <div className="container mx-auto px-4">
          <Stagger className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            {trustItems.map((item) => (
              <StaggerItem key={item.title}>
                <div className="h-full rounded-3xl p-8 bg-card border border-border hover-lift text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-primary flex items-center justify-center mx-auto mb-5 shadow-glow">
                    <item.icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="font-display text-lg font-bold mb-2">{item.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-3">{item.desc}</p>
                  {item.href && (
                    item.external ? (
                      <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary hover:underline">
                        {item.linkText}
                      </a>
                    ) : (
                      <Link to={item.href} className="text-sm font-semibold text-primary hover:underline">
                        {item.linkText}
                      </Link>
                    )
                  )}
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* BECOME A DISTRIBUTOR — product-focused entry point. Plan details
          (ranks, bonuses) live behind member login; nothing here promises
          earnings. */}
      <section className="relative py-24 overflow-hidden">
        <div className="container mx-auto px-4">
          <FadeIn className="max-w-3xl mx-auto text-center mb-12">
            <span className="text-primary font-semibold uppercase tracking-wider text-xs mb-4 block">— Sell Mountain Dweller</span>
            <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight mb-6">
              Become a <span className="text-gradient">distributor.</span>
            </h2>
            <p className="text-muted-foreground text-lg leading-relaxed">
              Distributors buy Mountain Dweller starter kits — bundles of our skincare and hair
              care products — and sell them to customers in their own city, with delivery,
              returns and customer support handled by our team.
            </p>
          </FadeIn>

          <Stagger className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto mb-12">
            {[
              {
                icon: ShoppingBag,
                title: "Start with products",
                desc: "Choose a starter kit and see exactly which products it includes and what it costs, before you pay anything.",
              },
              {
                icon: Truck,
                title: "We handle delivery",
                desc: "Orders are dispatched from Kasur with delivery across Pakistan, and unsold unopened products are covered by our buy-back terms.",
              },
              {
                icon: BadgeCheck,
                title: "Full details for members",
                desc: "Registered members can view the complete distributor plan, manage orders and track their team from their dashboard.",
              },
            ].map((item) => (
              <StaggerItem key={item.title}>
                <div className="h-full rounded-3xl p-8 bg-card border border-border hover-lift text-center">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-primary flex items-center justify-center mx-auto mb-5 shadow-glow">
                    <item.icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="font-display text-lg font-bold mb-2">{item.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>

          <FadeIn className="text-center">
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow h-14 px-8 text-base group">
                <Link to="/auth?tab=signup&next=/business-plan">Become a Distributor <ArrowRight className="ml-1 w-5 h-5 group-hover:translate-x-1 transition-transform" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full h-14 px-8 text-base">
                <Link to="/packages">View Starter Kits</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-4">
              Creating an account is free. You can review the full distributor plan inside your
              account before buying any kit.
            </p>
          </FadeIn>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="relative py-32 overflow-hidden">
        <div className="container mx-auto px-4">
          <FadeIn>
            <Tilt3D>
              <div className="relative max-w-5xl mx-auto rounded-[2.5rem] overflow-hidden bg-mountain text-mountain-foreground p-12 md:p-20 text-center">
                <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
                <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[40rem] h-[40rem] rounded-full bg-primary/30 blur-3xl animate-blob" />
                <div className="absolute -bottom-32 right-0 w-[30rem] h-[30rem] rounded-full bg-accent/30 blur-3xl animate-blob-delay" />
                <div className="relative">
                  <ShoppingBag className="w-12 h-12 text-primary-glow mx-auto mb-6 animate-float" />
                  <h2 className="font-display text-4xl md:text-6xl font-bold mb-6 tracking-tight">
                    Ready to <span className="text-gradient">shop?</span>
                  </h2>
                  <p className="text-mountain-foreground/70 text-lg mb-10 max-w-xl mx-auto">
                    Browse the full range and place your order today. Questions first? We are one message away.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow h-14 px-8 text-base group">
                      <Link to="/products">Shop Products <ArrowRight className="ml-1 w-5 h-5 group-hover:translate-x-1 transition-transform" /></Link>
                    </Button>
                    <Button asChild size="lg" variant="outline" className="rounded-full h-14 px-8 text-base bg-white/5 border-white/20 text-mountain-foreground hover:bg-white/10">
                      <Link to="/contact">Contact Us</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </Tilt3D>
          </FadeIn>
        </div>
      </section>
    </Layout>
  );
};

export default Index;
