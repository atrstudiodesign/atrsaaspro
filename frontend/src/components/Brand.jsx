export function AtrMark({ size = 32, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="12" y="12" width="40" height="40" rx="12" fill="none" stroke="currentColor" strokeWidth="7" />
      <path d="M22 36 31 23l11 18" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M27 34h10" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function AtrLogo({ subtitle, compact = false }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <AtrMark size={22} />
      </div>
      <div className="min-w-0 leading-tight">
        <p className="font-display text-sm font-bold tracking-tight text-foreground">
          ATR <span className="text-primary">SAAS</span>
        </p>
        {!compact && (
          <p className="max-w-[160px] truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {subtitle || "by atrstudio"}
          </p>
        )}
      </div>
    </div>
  );
}
