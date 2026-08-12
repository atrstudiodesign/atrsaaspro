import axios from "axios";

const configuredBackend = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "");

// Em produção, toda chamada passa pelo mesmo domínio do frontend (/api).
// O Vercel faz o proxy para o backend, eliminando CORS e problemas de cookie
// entre domínios. Em desenvolvimento local, mantemos a URL configurável.
export const API = process.env.NODE_ENV === "production"
  ? "/api"
  : `${configuredBackend || "http://localhost:8000"}/api`;

export const http = axios.create({
  baseURL: API,
  withCredentials: true,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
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

  return apiError(error.response?.data?.detail, fallback);
}

export const brl = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export const brlFull = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
