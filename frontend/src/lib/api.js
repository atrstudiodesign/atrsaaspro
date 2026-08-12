import axios from "axios";

const configuredBackend = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "");
const DASHBOARD_URL = "https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/dashboard-summary";
const CRM_URL = "https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/crm-api";
let currentAccessToken = "";

export const API = process.env.NODE_ENV === "production"
  ? "/api"
  : `${configuredBackend || "http://localhost:8000"}/api`;

export function setApiAccessToken(token = "") {
  currentAccessToken = token;
}

export const http = axios.create({
  baseURL: API,
  withCredentials: true,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

http.interceptors.request.use((config) => {
  const originalUrl = config.url || "";

  if (originalUrl === "/dashboard") {
    config.baseURL = "";
    config.url = DASHBOARD_URL;
    config.withCredentials = false;
  } else if (/^\/(leads|opportunities)(\/|$)/.test(originalUrl)) {
    config.baseURL = "";
    config.url = `${CRM_URL}?path=${encodeURIComponent(originalUrl)}`;
    config.withCredentials = false;
  }

  if (!config.withCredentials && currentAccessToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${currentAccessToken}`;
  }

  return config;
});

export function apiError(detail, fallback = "Algo deu errado. Tente novamente.") {
  if (detail == null) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e) => (e?.msg ? e.msg : JSON.stringify(e))).join(" ");
  if (detail?.msg) return detail.msg;
  return String(detail);
}

export function requestError(error, fallback = "Não foi possível concluir a solicitação.") {
  if (!error?.response) {
    if (error?.code === "ECONNABORTED") {
      return "O servidor demorou para responder. Tente novamente em alguns segundos.";
    }
    return "Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.";
  }

  return apiError(error.response?.data?.detail || error.response?.data?.error, fallback);
}

export const brl = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export const brlFull = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
