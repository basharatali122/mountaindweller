import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Phone, MapPin, Facebook, Instagram, Youtube, Sparkles, MessageCircle } from "lucide-react";
import logo from "@/assets/logo.jpg";
import { SITE } from "@/lib/site";
import { supabase } from "@/integrations/supabase/client";

export function Footer() {
  const [isMember, setIsMember] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setIsMember(!!session?.user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => setIsMember(!!session?.user));
    return () => subscription.unsubscribe();
  }, []);

  // Business Plan is members-only; logged-out visitors get the distributor
  // entry point instead.
  const exploreLinks = [
    { href: "/products", label: "Products" },
    { href: "/about", label: "About Us" },
    { href: "/packages", label: "Packages" },
    isMember
      ? { href: "/business-plan", label: "Business Plan" }
      : { href: "/auth?tab=signup&next=/business-plan", label: "Become a Distributor" },
    { href: "/contact", label: "Contact" },
  ];
  return (
    <footer className="relative bg-mountain text-mountain-foreground overflow-hidden">
      <div className="absolute inset-0 bg-gradient-mesh opacity-30 pointer-events-none" />
      <div className="absolute -top-20 left-1/4 w-96 h-96 rounded-full bg-primary/20 blur-3xl animate-blob pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full bg-accent/20 blur-3xl animate-blob-delay pointer-events-none" />

      <div className="relative container mx-auto px-4 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-3">
              <img src={logo} alt="Mountain Dweller" className="h-12 w-12 rounded-full object-cover ring-2 ring-white/20" />
              <span className="font-display text-xl font-bold">MountainDweller</span>
            </Link>
            <p className="text-mountain-foreground/70 text-sm leading-relaxed">
              Premium skincare and hair care, made for Pakistan. Quality-tested products with delivery across the country.
            </p>
            <div className="flex gap-2">
              {[
                { href: "https://www.tiktok.com/@mountain.deweller", icon: () => (<svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>) },
                { href: "https://www.instagram.com/mountaindweller321", icon: Instagram },
                { href: "https://www.facebook.com/share/16qBF6cvPK/", icon: Facebook },
                { href: "https://youtube.com/@mountaindweller321", icon: Youtube },
              ].map((s, i) => (
                <a key={i} href={s.href} target="_blank" rel="noopener noreferrer"
                  className="w-10 h-10 rounded-full bg-white/5 border border-white/10 hover:bg-gradient-primary hover:border-transparent flex items-center justify-center transition-all hover:-translate-y-0.5">
                  <s.icon />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-display text-sm uppercase tracking-wider mb-5 text-mountain-foreground/60">Explore</h4>
            <ul className="space-y-3">
              {exploreLinks.map((link) => (
                <li key={link.href}>
                  <Link to={link.href} className="text-mountain-foreground/70 hover:text-primary-glow transition-colors text-sm story-link">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm uppercase tracking-wider mb-5 text-mountain-foreground/60">Legal</h4>
            <ul className="space-y-3">
              {[
                { href: "/privacy-policy", label: "Privacy Policy" },
                { href: "/terms-and-conditions", label: "Terms and Conditions" },
                { href: "/refund-policy", label: "Cancellation & Refund Policy" },
                { href: "/shipping-and-cancellation-policy", label: "Shipping & Cancellation Policy" },
                { href: "/complaints", label: "Complaints & Redressal" },
                { href: "/ownership", label: "Ownership Statement" },
              ].map((link) => (
                <li key={link.href}>
                  <Link to={link.href} className="text-mountain-foreground/70 hover:text-primary-glow transition-colors text-sm story-link">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm uppercase tracking-wider mb-5 text-mountain-foreground/60">Contact</h4>
            <ul className="space-y-4">
              <li className="flex items-start gap-3"><MapPin className="w-5 h-5 text-primary-glow shrink-0 mt-0.5" /><span className="text-mountain-foreground/70 text-sm">{SITE.address}</span></li>
              <li className="flex items-center gap-3"><Phone className="w-5 h-5 text-primary-glow shrink-0" /><a href={SITE.telHref} className="text-mountain-foreground/70 hover:text-primary-glow text-sm">{SITE.phoneDisplay}</a></li>
              <li className="flex items-center gap-3"><MessageCircle className="w-5 h-5 text-primary-glow shrink-0" /><a href={SITE.whatsappHref} target="_blank" rel="noopener noreferrer" className="text-mountain-foreground/70 hover:text-primary-glow text-sm">WhatsApp us</a></li>
              <li className="flex items-center gap-3"><Mail className="w-5 h-5 text-primary-glow shrink-0" /><a href={SITE.emailHref} className="text-mountain-foreground/70 hover:text-primary-glow text-sm break-all">{SITE.email}</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 mt-16 pt-8 space-y-4">
          <p className="text-mountain-foreground/60 text-xs leading-relaxed max-w-3xl">
            {SITE.legalName} — a private limited company registered with the
            Securities and Exchange Commission of Pakistan (SECP). Incorporation / UIN:{" "}
            <strong>{SITE.secpCuin}</strong> · FBR NTN: <strong>{SITE.ntn}</strong> · Incorporated {SITE.incorporated} ·
            {SITE.address}.{" "}
            <a
              href={SITE.secpVerifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-glow hover:underline"
            >
              Verify registration
            </a>
          </p>
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-mountain-foreground/50 text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary-glow" />
              © 2026 MOUNTAINDWELLER (PRIVATE) LIMITED. All rights reserved.
            </p>
            <a href={SITE.url} className="text-mountain-foreground/50 hover:text-primary-glow text-sm transition-colors">{SITE.domain}</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
