export function AtrMark({ size = 32, className = "" }) {
  return (
    <span style={{ width: size, height: size }} className={`inline-flex shrink-0 overflow-hidden rounded-full border border-[#00C853]/30 bg-black ${className}`} aria-hidden="true">
      <img src="/atrstudio-logo.png" alt="" className="h-full w-full object-cover object-right" />
    </span>
  );
}

export function AtrLogo({ subtitle, compact = false }) {
  if (compact) return <img src="/atrstudio-logo.png" alt="ATR Studio" className="h-10 w-[118px] object-contain object-left" />;
  return (
    <div className="min-w-0" aria-label="ATR Studio">
      <img src="/atrstudio-logo.png" alt="ATR Studio — Ideias que viram presença" className="h-[68px] w-[176px] object-contain object-left" />
      {subtitle ? <p className="-mt-2 max-w-[180px] truncate text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{subtitle}</p> : null}
    </div>
  );
}
