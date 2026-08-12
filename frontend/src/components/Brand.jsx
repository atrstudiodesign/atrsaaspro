export function AtrMark({ size = 30, className = "" }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-[#050706] ${className}`}
      aria-hidden="true"
    >
      <span className="absolute inset-[1px] rounded-full border-[1.5px] border-white/95" />
      <span className="absolute h-[74%] w-[74%] translate-x-[2px] rounded-full border-[1.5px] border-[#00C853]" />
      <span className="h-[42%] w-[42%] rounded-full bg-[#6EEB3B]" />
      <span className="absolute -right-[1px] -top-[3px] h-2 w-2 rounded-full border border-[#00C853] bg-[#050706]">
        <span className="absolute inset-[2px] rounded-full bg-[#6EEB3B]" />
      </span>
    </span>
  );
}

export function AtrLogo({ subtitle, compact = false }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5" aria-label="ATR Studio SaaS">
      {compact ? (
        <AtrMark size={30} />
      ) : (
        <div className="min-w-0 leading-none">
          <div className="flex items-center gap-1">
            <span className="font-display text-[22px] font-medium tracking-[-0.055em] text-[#00C853]">atr</span>
            <span className="font-display text-[22px] font-light tracking-[-0.055em] text-foreground">studi</span>
            <AtrMark size={20} />
            <span className="ml-1 rounded border border-[#00C853]/25 bg-[#00C853]/10 px-1.5 py-1 text-[8px] font-bold uppercase tracking-[0.12em] text-[#00A844] dark:text-[#6EEB3B]">SaaS</span>
          </div>
          <p className="mt-1.5 max-w-[190px] truncate text-[8px] font-bold uppercase tracking-[0.23em] text-[#00A844] dark:text-[#6EEB3B]">
            {subtitle || "IDEIAS QUE VIRAM PRESENÇA"}
          </p>
        </div>
      )}
    </div>
  );
}
