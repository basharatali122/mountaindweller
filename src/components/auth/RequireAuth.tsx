import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Lock, Loader2 } from "lucide-react";

interface RequireAuthProps {
  children: ReactNode;
  /** Short neutral explanation shown to logged-out visitors. */
  message?: string;
}

/**
 * Members-only gate for distributor-plan content.
 *
 * Logged-out visitors never see the protected page: they get a short neutral
 * message and are sent to /auth with a `next` return path, so after login or
 * signup they land back on the page they asked for.
 *
 * Note: this is presentation-layer gating. The amounts themselves must also
 * be protected server-side (member-only queries / column privileges) so the
 * data is not shipped to anonymous clients at all — see the new-database
 * plan. Pages using this gate must not fetch member-only data before the
 * session check passes (children mount only after a session exists).
 */
export const RequireAuth = ({
  children,
  message = "The distributor business plan is available to registered members. Create a free account or log in to view the full plan details.",
}: RequireAuthProps) => {
  const location = useLocation();
  const [status, setStatus] = useState<"loading" | "authed" | "anon">("loading");

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!cancelled) setStatus(session?.user ? "authed" : "anon");
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) setStatus(session?.user ? "authed" : "anon");
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  if (status === "loading") {
    return (
      <Layout>
        <div className="min-h-[70vh] flex items-center justify-center">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (status === "anon") {
    const next = encodeURIComponent(location.pathname);
    return (
      <Layout>
        <section className="relative pt-36 pb-24 overflow-hidden bg-gradient-hero">
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-xl mx-auto text-center bg-card border border-border rounded-3xl p-10 shadow-elegant">
              <div className="w-16 h-16 rounded-2xl mx-auto mb-6 flex items-center justify-center bg-gradient-primary shadow-glow">
                <Lock className="w-8 h-8 text-white" />
              </div>
              <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mb-4">
                Members only
              </h1>
              <p className="text-muted-foreground leading-relaxed mb-8">{message}</p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground shadow-glow">
                  <Link to={`/auth?next=${next}`}>Log in</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="rounded-full">
                  <Link to={`/auth?tab=signup&next=${next}`}>Create free account</Link>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-6">
                Our products, prices and company policies are open to everyone — see the{" "}
                <Link to="/products" className="text-primary underline underline-offset-2">
                  products page
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </Layout>
    );
  }

  return <>{children}</>;
};
