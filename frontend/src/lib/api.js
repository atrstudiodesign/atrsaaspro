import axios from "axios";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";

const DASHBOARD_URL = `${FUNCTIONS_BASE}/dashboard-summary`;
const CRM_URL = `${FUNCTIONS_BASE}/crm-api`;
const OPERATIONS_URL = `${FUNCTIONS_BASE}/operational-api`;
const PLATFORM_URL = `${FUNCTIONS_BASE}/platform-api`;
const MARKETING_URL = `${FUNCTIONS_BASE}/marketing-api`;
const AGENCY_MANUAL_ADMIN_URL = `${FUNCTIONS_BASE}/agency-manual-admin`;
const TENANT_ADMIN_URL = `${FUNCTIONS_BASE}/tenant-admin-api`;
const TEAM_URL = `${FUNCTIONS_BASE}/team-api`;
const WHATSAPP_URL = `${FUNCTIONS_BASE}/whatsapp-api`;
const WHATSAPP_ONBOARDING_URL = `${FUNCTIONS_BASE}/whatsapp-onboarding`;
const WORKFLOW_URL = `${FUNCTIONS_BASE}/workflow-api`;
const PROJECT_COLLABORATION_URL = `${FUNCTIONS_BASE}/project-collaboration-api`;
const PORTAL_URL = `${FUNCTIONS_BASE}/portal-api`;
const CLIENT_PRODUCTION_URL = `${FUNCTIONS_BASE}/client-production-api`;
const BILLING_URL = `${FUNCTIONS_BASE}/billing-api`;
const INTEGRATIONS_URL = `${FUNCTIONS_BASE}/integration-settings`;
const COMMERCIAL_DOCS_URL = `${FUNCTIONS_BASE}/commercial-docs-api`;
const SERVICE_REPORTS_URL = `${FUNCTIONS_BASE}/service-reports-api`;
const FILES_URL = `${FUNCTIONS_BASE}/files-api`;
const BRANDING_URL = `${FUNCTIONS_BASE}/tenant-branding-api`;
const PASSWORD_URL = `${FUNCTIONS_BASE}/settings-password`;
const AI_ASSISTANT_URL = "/api/ai-assistant";
const GROWTH_ADMIN_URL = `${FUNCTIONS_BASE}/growth-admin-api`;
const GOOGLE_OAUTH_URL = `${FUNCTIONS_BASE}/google-oauth`;
const GOOGLE_INSIGHTS_URL = `${FUNCTIONS_BASE}/google-insights`;
const ATR_ADMIN_SYNC_URL = `${FUNCTIONS_BASE}/atr-admin-sync`;
let currentAccessToken = "";
let authRecoveryHandler = null;
let authRecoveryPromise = null;

export const API = "";
export function setApiAccessToken(token = "") { currentAccessToken = token; }
export function setApiAuthRecoveryHandler(handler = null) { authRecoveryHandler = typeof handler === "function" ? handler : null; }
export const http = axios.create({ baseURL: API, withCredentials: false, timeout: 20000, headers: { "Content-Type": "application/json" } });

http.interceptors.request.use((config) => {
  const originalUrl = config.url || "";
  if (/^https?:\/\//i.test(originalUrl)) return config;
  config.baseURL = "";
  config.withCredentials = false;

  if (originalUrl === "/api/adega-subscriptions" || /^\/api\/lead-hunter(?:\?|$)/.test(originalUrl)) config.url = originalUrl;
  else if (originalUrl === "/dashboard" || originalUrl === "/dashboard?mode=realtime") config.url = DASHBOARD_URL + originalUrl.slice("/dashboard".length);
  else if (originalUrl === "/client-production") config.url = CLIENT_PRODUCTION_URL;
  else if (originalUrl === "/branding/logo") config.url = BRANDING_URL;
  else if (originalUrl === "/project-collaboration") config.url = PROJECT_COLLABORATION_URL;
  else if (originalUrl.startsWith("/project-guest")) config.url = `${FUNCTIONS_BASE}/project-guest-api${originalUrl.replace("/project-guest","")}`;
  else if (/^\/engajar(?:\?|$)/.test(originalUrl)) config.url = `${FUNCTIONS_BASE}/engajar-api${originalUrl.slice("/engajar".length)}`;
  else if (originalUrl === "/private-growth-report") config.url = `${FUNCTIONS_BASE}/private-growth-report-api`;
  else if (/^\/social-studio(?:\?|$)/.test(originalUrl)) config.url = `${FUNCTIONS_BASE}/social-studio-api${originalUrl.slice("/social-studio".length)}`;
  else if (/^\/portal(\/|$)/.test(originalUrl)) config.url = `${PORTAL_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/portal/, "") || "/summary")}`;
  else if (/^\/billing(\/|$)/.test(originalUrl)) config.url = `${BILLING_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/billing/, "") || "/status")}`;
  else if (/^\/hunter(\/|$)/.test(originalUrl)) {
    const hunterUrl = new URL(originalUrl, window.location.origin);
    hunterUrl.searchParams.set("path", hunterUrl.pathname.replace(/^\/hunter/, "") || "/overview");
    config.url = `/api/lead-hunter?${hunterUrl.searchParams.toString()}`;
  }
  else if (/^\/ai(\/|$)/.test(originalUrl)) config.url = `${AI_ASSISTANT_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/ai\/?/, "") || "")}`;
  else if (originalUrl.startsWith("/atr-admin-sync")) config.url = `${ATR_ADMIN_SYNC_URL}${originalUrl.replace("/atr-admin-sync","")}`;
  else if (originalUrl.startsWith("/google-insights")) config.url = `${GOOGLE_INSIGHTS_URL}${originalUrl.replace("/google-insights","")}`;
  else if (/^\/google-oauth(\/|$)/.test(originalUrl)) config.url = `${GOOGLE_OAUTH_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/google-oauth\/?/, "") || "")}`;
  else if (/^\/(growth|seo-admin|traffic-admin|security-admin|webhook-admin)(\/|$)/.test(originalUrl)) config.url = `${GROWTH_ADMIN_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/(growth|seo-admin|traffic-admin|security-admin|webhook-admin)\/?/, "") || "")}`;
  else if (/^\/integrations(\/|$)/.test(originalUrl)) config.url = `${INTEGRATIONS_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/integrations/, "") || "/")}`;
  else if (/^\/marketing(\/|$)/.test(originalUrl)) config.url = `${MARKETING_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/marketing/, "") || "/")}`;
  else if (/^\/commercial(\/|$)/.test(originalUrl)) config.url = `${COMMERCIAL_DOCS_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/commercial/, "") || "/")}`;
  else if (/^\/service-reports(\/|$)/.test(originalUrl)) config.url = `${SERVICE_REPORTS_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/service-reports/, "") || "/reports")}`;
  else if (/^\/files(\/|$)/.test(originalUrl)) config.url = `${FILES_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/files/, "") || "/")}`;
  else if (/^\/team(\/|$)/.test(originalUrl)) config.url = `${TEAM_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/team/, "") || "/")}`;
  else if (/^\/admin\/agency-manual(?:\?|$)/.test(originalUrl)) config.url = AGENCY_MANUAL_ADMIN_URL + originalUrl.slice("/admin/agency-manual".length);
  else if (/^\/admin\/tenant-actions(\/|$)/.test(originalUrl)) config.url = `${TENANT_ADMIN_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/admin\/tenant-actions/, "") || "/")}`;
  else if (originalUrl === "/workflow/dispatch") config.url = `${WORKFLOW_URL}/dispatch`;
  else if (/^\/(leads|opportunities)(\/|$)/.test(originalUrl)) config.url = `${CRM_URL}?path=${encodeURIComponent(originalUrl)}`;
  else if (originalUrl === "/settings/password") config.url = PASSWORD_URL;
  else if (/^\/whatsapp-onboarding(\/|$)/.test(originalUrl)) config.url = `${WHATSAPP_ONBOARDING_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/whatsapp-onboarding/, "") || "/")}`;
  else if (/^\/whatsapp(\/|$)/.test(originalUrl)) config.url = `${WHATSAPP_URL}?path=${encodeURIComponent(originalUrl.replace(/^\/whatsapp/, "") || "/")}`;
  else if (/^\/(admin|niches|clients|services|proposals|service_orders|workflow_rules|workflow_runs|forms|submissions|plans|subscriptions|client_links|tenant-profile)(\/|$)/.test(originalUrl)) config.url = `${PLATFORM_URL}?path=${encodeURIComponent(originalUrl)}`;
  else if (originalUrl.startsWith("/")) config.url = `${OPERATIONS_URL}?path=${encodeURIComponent(originalUrl)}`;

  if (currentAccessToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${currentAccessToken}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    if (error?.response?.status !== 401 || !config || config.__atrAuthRetried || !authRecoveryHandler) {
      return Promise.reject(error);
    }

    config.__atrAuthRetried = true;
    try {
      if (!authRecoveryPromise) {
        authRecoveryPromise = Promise.resolve(authRecoveryHandler()).finally(() => {
          authRecoveryPromise = null;
        });
      }
      const nextToken = await authRecoveryPromise;
      if (!nextToken) return Promise.reject(error);

      setApiAccessToken(nextToken);
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${nextToken}`;
      return http(config);
    } catch (_) {
      return Promise.reject(error);
    }
  },
);

export function apiError(detail, fallback = "Algo deu errado. Tente novamente.") {
  if (detail == null) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e) => (e?.msg ? e.msg : JSON.stringify(e))).join(" ");
  if (detail?.msg) return detail.msg;
  if (detail?.error) return detail.error;
  return String(detail);
}

export function requestError(error, fallback = "Não foi possível concluir a solicitação.") {
  if (!error?.response) {
    if (error?.code === "ECONNABORTED") return "O servidor demorou para responder. Tente novamente em alguns segundos.";
    return "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
  }
  return apiError(error.response?.data?.detail || error.response?.data?.error, fallback);
}

export const brl = (n) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const brlFull = (n) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
