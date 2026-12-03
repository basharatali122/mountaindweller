import { Layout } from "@/components/layout/Layout";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Home } from "lucide-react";
import { FadeIn, AuroraBackground } from "@/components/anim/Primitives";

const NotFound = () => {
  return (
    <Layout>
      <section className="relative pt-36 pb-24 min-h-[70vh] flex items-center overflow-hidden bg-gradient-hero">
        <AuroraBackground />
        <div className="container mx-auto px-4 relative z-10">
          <FadeIn className="max-w-2xl mx-auto text-center">
            <div className="font-display text-8xl md:text-9xl font-bold text-gradient mb-6">404</div>
            <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Page not found
            </h1>
            <p className="text-muted-foreground text-lg mb-10">
              The page you are looking for may have moved or no longer exists.
              Head back home or browse our products instead.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild size="lg" className="rounded-full bg-gradient-primary text-primary-foreground hover:opacity-90 shadow-glow h-14 px-8 text-base group">
                <Link to="/">Back to Home <Home className="ml-1 w-5 h-5" /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full h-14 px-8 text-base glass-strong group">
                <Link to="/products">Shop Products <ArrowRight className="ml-1 w-5 h-5 group-hover:translate-x-1 transition-transform" /></Link>
              </Button>
            </div>
          </FadeIn>
        </div>
      </section>
    </Layout>
  );
};

export default NotFound;
