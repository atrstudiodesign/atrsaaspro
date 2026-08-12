export function AtrMark({ size = 32, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M10 48 29 12h7l18 36h-9l-4-8H24l-4 8h-10Zm18-16h9l-4.5-9L28 32Z" fill="currentColor" />
    </svg>
  );
}

export function AtrLogo({ subtitle, compact = false }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5" aria-label="ATR Studio SaaS">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground text-background">
        <AtrMark size={23} />
      </div>
      <div className="min-w-0 leading-tight">
        <p className="font-display text-[15px] font-extrabold tracking-[-0.03em] text-foreground">
          ATR <span className="font-semibold">STUDIO</span><span className="ml-1 text-[10px] font-bold uppercase tracking-[0.12em] text-primary">SaaS</span>
        </p>
        {!compact && (
          <p className="max-w-[165px] truncate text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            {subtitle || "ideias que viram presença"}
          </p>
        )}
      </div>
    </div>
  );
}
