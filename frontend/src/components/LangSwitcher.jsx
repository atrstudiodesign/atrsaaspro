import { PUBLIC_LANGS, usePublicLang } from "@/lib/usePublicLang";

export default function LangSwitcher({ className = "" }) {
  const { lang, setLang } = usePublicLang();
  return (
    <div
      role="group"
      aria-label="Language / Idioma"
      className={`inline-flex items-center rounded-full border border-white/20 p-1 ${className}`}
    >
      {PUBLIC_LANGS.map(([code, label]) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={`rounded-full px-2.5 py-1 text-[11px] font-black transition ${
            lang === code ? "bg-[#caff21] text-[#061006]" : "text-white/70 hover:text-white"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
