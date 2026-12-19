

const ORIGIN = "https://saas.atrstudio.com.br";
const ID = "G-L6F5BMPRNP";
const DISABLE = "ga-disable-" + ID;
export const CONSENT_KEY = "atr_saas_analytics_v1";
const DENIED = { analytics_storage:"denied", ad_storage:"denied", ad_user_data:"denied", ad_personalization:"denied" };
const GRANTED = { ...DENIED, analytics_storage:"granted" };

export function normalizeMarketingPath(pathname) {
  return typeof pathname === "string" ? pathname.replace(/\/+$/, "").toLowerCase() || "/" : "";
}

export function isMarketingPage(pathname, pages) {
  return Object.hasOwn(pages, normalizeMarketingPath(pathname));
}

export function marketingAllowed(pathname, pages) {
  return isMarketingPage(pathname, pages) || normalizeMarketingPath(pathname) === "/registrar";
}

export function readMarketingConsent(win) {
  try {
    const value = win.localStorage.getItem(CONSENT_KEY);
    return value === "allow" || value === "deny" ? value : null;
  } catch { return null; }
}

export function saveMarketingConsent(win, value) {
  try { win.localStorage.setItem(CONSENT_KEY, value); } catch { /* optional persistent preference */ }
}

export function identifyContact(href) {
  if (typeof href !== "string") return null;
  if (/^tel:/i.test(href)) return "phone";
  let url;
  try { url = new URL(href); } catch { return null; }
  if (url.protocol !== "https:") return null;
  if (url.hostname === "wa.me" || url.hostname === "api.whatsapp.com" || url.hostname === "web.whatsapp.com") return "whatsapp";
  return null;
}

export function syncMarketingMeasurement(win, pathname, consent, pages) {
  const allowed = win.location.hostname === "saas.atrstudio.com.br" && consent === "allow" && marketingAllowed(pathname, pages);
  win[DISABLE] = !allowed;
  if (!allowed) {
    if (win.__atrMarketingStarted) win.gtag("consent", "update", DENIED);
    return false;
  }
  const page_location = ORIGIN + normalizeMarketingPath(pathname);
  if (!win.__atrMarketingStarted) {
    win.dataLayer = win.dataLayer || [];
    win.gtag = win.gtag || function () { win.dataLayer.push(arguments); };
    win.gtag("consent", "default", DENIED);
    win.gtag("consent", "update", GRANTED);
    win.gtag("js", new Date());
    win.gtag("config", ID, { send_page_view:false, allow_google_signals:false, allow_ad_personalization_signals:false, page_location, page_referrer:"" });
    const script = win.document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
    win.document.head.appendChild(script);
    win.__atrMarketingStarted = true;
  } else {
    win.gtag("consent", "update", GRANTED);
  }
  win.gtag("set", { page_location, page_referrer:"" });
  return true;
}

export function trackMarketing(win, name, channel, pages) {
  const path = normalizeMarketingPath(win.location.pathname);
  if (!win.__atrMarketingStarted || win[DISABLE] !== false || !marketingAllowed(path, pages)) return false;
  let details;
  if (name === "contact_click" && isMarketingPage(path, pages) && (channel === "whatsapp" || channel === "phone")) {
    details = { contact_channel:channel };
  } else if (name === "sign_up" && path === "/registrar") {
    details = { method:"direct_registration" };
  } else if (name === "page_view") {
    details = {};
  } else return false;
  win.gtag("event", name, { ...details, send_to:ID, page_location:ORIGIN + path, page_referrer:"" });
  return true;
}
