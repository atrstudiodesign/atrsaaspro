export function AtrMark({ size = 32, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="8" />
      <circle cx="32" cy="32" r="10" fill="#00B050" />
    </svg>
  );
}

export function AtrLogo({ subtitle, compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-foreground text-background">
        <AtrMark size={22} className="text-[#00B050]" />
      </div>
      <div className="leading-tight">
        <p className="font-display text-sm font-bold tracking-tight">
          ATR <span className="text-primary">SAAS</span>
        </p>
        {!compact && (
          <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {subtitle || "by atrstudio"}
          </p>
        )}
      </div>
    </div>
  );
}
