interface PolicyLinksProps {
  className?: string;
  /** Wording before the links. Defaults to the checkout agreement line. */
  prefix?: string;
}

/**
 * Short policy agreement line shown at payment points (checkout,
 * package orders, deposits). Links open in a new tab so an open
 * dialog never loses the customer's entered details.
 */
export function PolicyLinks({
  className = "",
  prefix = "By continuing, you agree to our",
}: PolicyLinksProps) {
  const linkClass = "text-primary underline underline-offset-2 hover:text-primary/80";
  return (
    <p className={`text-xs text-muted-foreground leading-relaxed ${className}`}>
      {prefix}{" "}
      <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer" className={linkClass}>
        Terms and Conditions
      </a>
      ,{" "}
      <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className={linkClass}>
        Cancellation &amp; Refund Policy
      </a>
      ,{" "}
      <a href="/shipping-and-cancellation-policy" target="_blank" rel="noopener noreferrer" className={linkClass}>
        Shipping &amp; Cancellation Policy
      </a>{" "}
      and{" "}
      <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className={linkClass}>
        Privacy Policy
      </a>
      .
    </p>
  );
}
