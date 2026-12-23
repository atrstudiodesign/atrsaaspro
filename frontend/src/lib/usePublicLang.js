import { useCallback, useEffect, useState } from "react";
import copy from "@/lib/public-pages-copy.json";

// Same storage key used by the landing page (Landing.jsx), so the language
// chosen there persists across every public page and vice versa.
export const LANG_KEY = "atr-saas-lang";
export const LANG_EVENT = "atr-saas-lang-change";
export const PUBLIC_LANGS = [
  ["pt-BR", "PT-BR"],
  ["en", "EN"],
  ["es", "ES"],
];

function readLang() {
  try {
    const saved = window.localStorage.getItem(LANG_KEY);
    return PUBLIC_LANGS.some(([code]) => code === saved) ? saved : "pt-BR";
  } catch {
    return "pt-BR";
  }
}

export function usePublicLang() {
  const [lang, setLangState] = useState(readLang);

  useEffect(() => {
    const sync = () => setLangState(readLang());
    window.addEventListener("storage", sync);
    window.addEventListener(LANG_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(LANG_EVENT, sync);
    };
  }, []);

  const setLang = useCallback((next) => {
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      /* storage unavailable: keep the choice for this session only */
    }
    document.documentElement.lang = next;
    setLangState(next);
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);

  return { lang, setLang };
}

// Returns the translated copy for a section, or null for pt-BR so pages
// keep rendering their original Portuguese text untouched.
export function usePublicCopy(section) {
  const { lang, setLang } = usePublicLang();
  const t = lang === "pt-BR" ? null : copy[lang]?.[section] ?? null;
  return { lang, setLang, t };
}

export function publicCopyFor(lang, section) {
  return lang === "pt-BR" ? null : copy[lang]?.[section] ?? null;
}
