import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import pages from "@/marketing-pages.json";
import {
  identifyContact, isMarketingPage, marketingAllowed, normalizeMarketingPath,
  readMarketingConsent, saveMarketingConsent, syncMarketingMeasurement, trackMarketing,
} from "@/lib/marketing-measurement.mjs";
import { publicCopyFor, usePublicLang } from "@/lib/usePublicLang";

const BASE = "https://saas.atrstudio.com.br";
function writeMeta(key, name, value) {
  const existing = document.head.querySelector('meta[' + key + '="' + name + '"]');
  if (!value) { existing?.remove(); return; }
  const element = existing || document.createElement("meta");
  element.setAttribute(key, name);
  element.content = value;
  if (!existing) document.head.append(element);
}

export default function MarketingRoute() {
  const { pathname } = useLocation();
  const route = normalizeMarketingPath(pathname);
  const { lang } = usePublicLang();
  const consentCopy = publicCopyFor(lang, "consent");
  const [consent, setConsent] = useState(() => readMarketingConsent(window));
  const [editing, setEditing] = useState(false);
  const previous = useRef(null);
  const publicPage = isMarketingPage(route, pages);
  useEffect(() => {
    const basePage = Object.hasOwn(pages, route) ? pages[route] : null;
    const translated = publicCopyFor(lang, "meta")?.[route];
    const page = basePage && translated ? { ...basePage, ...translated } : basePage;
    const canonicalUrl = page ? BASE + route : null;
    document.title = page?.title || "ATR SaaS Pro";
    document.documentElement.lang = lang;
    writeMeta("name", "description", page?.description);
    writeMeta("name", "robots", page ? "index, follow, max-image-preview:large" : "noindex, nofollow");
    writeMeta("name", "googlebot", null);
    writeMeta("name", "bingbot", null);
    writeMeta("property", "og:title", page?.title);
    writeMeta("property", "og:description", page?.description);
    writeMeta("property", "og:url", canonicalUrl);
    writeMeta("name", "twitter:title", page?.title);
    writeMeta("name", "twitter:description", page?.description);
    const canonical = document.head.querySelector('link[rel="canonical"]');
    if (canonicalUrl) {
      const element = canonical || document.createElement("link");
      element.rel = "canonical";
      element.href = canonicalUrl;
      if (!canonical) document.head.append(element);
    } else {
      canonical?.remove();
    }
    // Initial response already includes route-specific schema. Refresh after SPA navigation, without inheriting another page.
    const schema = document.head.querySelector('script[type="application/ld+json"]');
    if (schema) {
      try { const parsed = JSON.parse(schema.textContent); if (parsed.url === canonicalUrl && parsed.inLanguage === lang) return; } catch { /* replace stale schema */ }
      schema.remove();
    }
    if (page) {
      const data = route === "/" ?
        { "@context": "https://schema.org", "@type": "WebApplication", "@id": BASE + "/#software", name: "ATR SaaS Pro", url: canonicalUrl, description: page.description, applicationCategory: "BusinessApplication", operatingSystem: "Web", inLanguage: lang, publisher: { "@type": "Organization", name: "ATR Studio", url: "https://atrstudio.com.br/" } } :
        { "@context": "https://schema.org", "@type": "WebPage", name: page.title, url: canonicalUrl, description: page.description, inLanguage: lang, isPartOf: { "@type": "WebSite", name: "ATR SaaS Pro", url: BASE + "/" } };
      const element = document.createElement("script");
      element.type = "application/ld+json";
      element.textContent = JSON.stringify(data);
      document.head.append(element);
    }
  }, [route, lang]);

  useEffect(() => {
    if (!syncMarketingMeasurement(window, route, consent, pages)) { previous.current = null; return; }
    if (previous.current !== route) {
      trackMarketing(window, "page_view", null, pages);
      previous.current = route;
    }
    if (!publicPage) return;
    const onClick = event => {
      if (!event.isTrusted || event.button !== 0 || event.defaultPrevented) return;
      const anchor = event.target.closest?.("a[href]");
      const channel = identifyContact(anchor?.getAttribute("href"));
      if (channel) trackMarketing(window, "contact_click", channel, pages);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [route, consent, publicPage]);

  const choose = value => {
    saveMarketingConsent(window, value);
    syncMarketingMeasurement(window, route, value, pages);
    setConsent(value);
    setEditing(false);
  };
  if (!marketingAllowed(route, pages)) return null;
  if (!editing && consent) {
    return publicPage ? <button type="button" onClick={() => setEditing(true)} className="fixed bottom-3 left-3 z-40 rounded-full border border-white/20 bg-[#0c1911] px-3 py-2 text-xs font-medium text-white">{consentCopy?.preferences || "Preferências de medição"}</button> : null;
  }
  return (
    <aside aria-label={consentCopy?.preferences || "Preferências de medição"} className="fixed bottom-20 left-3 right-3 z-[45] max-w-[23rem] md:bottom-3 rounded-xl border border-white/20 bg-[#0c1911] p-3 text-left text-white shadow-lg">
      <p className="text-xs leading-relaxed">{consentCopy?.text || "A medição com Google Analytics é opcional. A recusa não afeta o uso do sistema."} <Link to="/privacidade" className="underline">{consentCopy?.privacy || "Privacidade"}</Link></p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => choose("deny")} className="rounded-md border border-white/35 px-3 py-2 text-xs font-bold">{consentCopy?.deny || "Não permitir"}</button>
        <button type="button" onClick={() => choose("allow")} className="rounded-md bg-[#caff21] px-3 py-2 text-xs font-bold text-black">{consentCopy?.allow || "Permitir medição"}</button>
      </div>
    </aside>
  );
}
