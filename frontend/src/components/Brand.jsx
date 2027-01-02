import { useTheme } from "@/context/ThemeContext";

const PRODUCT_BRAND = "/brands/atrsaaspro";

export function AtrMark({ size = 32, className = "" }) {
  return (
    <span style={{ width: size, height: size }} className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`} aria-hidden="true">
      <img src={`${PRODUCT_BRAND}/app-icon.svg`} alt="" className="h-full w-full object-contain" />
    </span>
  );
}

export function AtrLogo({ subtitle, compact = false, variant = "dark" }) {
  const theme = useTheme()?.theme;
  const selected = variant === "auto" ? (theme === "light" ? "light" : "dark") : variant;
  const src = `${PRODUCT_BRAND}/logo-${selected === "light" ? "light" : "dark"}.svg`;
  if (compact) return <img src={src} alt="ATR SaaS Pro" className="h-[44px] w-[132px] object-contain object-left" />;
  return (
    <div className="min-w-0" aria-label="ATR SaaS Pro">
      <img src={src} alt="ATR SaaS Pro" className="h-[66px] w-[188px] object-contain object-left" />
      {subtitle ? <p className="sr-only">{subtitle}</p> : null}
    </div>
  );
}
