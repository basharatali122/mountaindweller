interface EarningsDisclaimerProps {
  className?: string;
  /** Dark-background variant for hero/CTA sections. */
  dark?: boolean;
}

/**
 * Earnings disclaimer shown next to every bonus/earnings claim on the
 * Packages and Business Plan pages (audit H-07 / Safepay AUP alignment).
 */
export function EarningsDisclaimer({ className = "", dark = false }: EarningsDisclaimerProps) {
  return (
    <div
      className={`rounded-xl border p-4 text-sm leading-relaxed ${
        dark
          ? "bg-white/10 border-white/20 text-mountain-foreground/90"
          : "bg-primary/5 border-primary/20 text-muted-foreground"
      } ${className}`}
      role="note"
    >
      <strong className={dark ? "text-mountain-foreground" : "text-foreground"}>
        Please read:
      </strong>{" "}
      Bonuses depend on genuine product sales to customers. Amounts shown are the fixed
      bonuses configured for each kit and apply only when the related product sale is
      completed and verified. No income is guaranteed, and most distributors earn little
      or nothing. Mountain Dweller does not promise fixed, instant or passive returns.
    </div>
  );
}
