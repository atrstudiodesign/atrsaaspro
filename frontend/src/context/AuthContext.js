import { createContext, useContext, useEffect, useState } from "react";
import { setApiAccessToken, setApiAuthRecoveryHandler } from "@/lib/api";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";

const AuthContext = createContext(null);
const SESSION_KEY = "atr_saas_session";

async function postAuth(endpoint, payload, token = "") {
  let response;
  try {
    response = await fetch(`${FUNCTIONS_BASE}/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload || {}),
    });
  } catch (_) {
    throw new Error("Não foi possível conectar ao serviço de autenticação.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || "Não foi possível autenticar.");
  return data;
}

async function postPlatform(path, payload, token) {
  let response;
  try {
    response = await fetch(`${FUNCTIONS_BASE}/platform-api?path=${encodeURIComponent(path)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload || {}),
    });
  } catch (_) {
    throw new Error("Não foi possível conectar ao serviço da empresa.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || "Não foi possível trocar de empresa.");
  return data;
}

function readStoredSession() {
  try { const raw = sessionStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : null; }
  catch (_) { return null; }
}
function storeSession(session) {
  try {
    // Never persist authentication tokens between browser sessions.
    localStorage.removeItem(SESSION_KEY);
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch (_) {
    if (session) throw new Error("Armazenamento seguro de sessão indisponível.");
  }
}
async function loadProfile(accessToken) { return postAuth("auth-profile", {}, accessToken); }
async function ensureSession(session) {
  if (!session?.access_token) return null;
  const now = Math.floor(Date.now() / 1000);
  if (session.expires_at && Number(session.expires_at) > now + 30) return session;
  if (!session.refresh_token) return null;
  return postAuth("auth-refresh", { refresh_token: session.refresh_token });
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);

  useEffect(() => {
    let active = true;
    const clearSession = () => {
      storeSession(null);
      setApiAccessToken("");
      if (active) {
        setSession(null);
        setUser(false);
      }
    };
    const recoverApiSession = async () => {
      const stored = readStoredSession();
      if (!stored?.refresh_token) {
        clearSession();
        return "";
      }
      try {
        const refreshed = await postAuth("auth-refresh", { refresh_token: stored.refresh_token });
        if (!refreshed?.access_token) throw new Error("Sessão expirada.");
        if (!active) return "";
        storeSession(refreshed);
        setApiAccessToken(refreshed.access_token);
        setSession(refreshed);
        return refreshed.access_token;
      } catch (_) {
        clearSession();
        return "";
      }
    };
    const restore = async () => {
      const stored = readStoredSession();
      if (!stored) { setApiAccessToken(""); if (active) setUser(false); return; }
      try {
        const validSession = await ensureSession(stored);
        if (!validSession) throw new Error("Sessão expirada.");
        const profile = await loadProfile(validSession.access_token);
        if (!active) return;
        storeSession(validSession); setApiAccessToken(validSession.access_token); setSession(validSession); setUser(profile);
      } catch (_) {
        clearSession();
      }
    };

    // Invalidate legacy persistent sessions before restoring tab-scoped sessions.
    try { localStorage.removeItem(SESSION_KEY); } catch (_) {}
    setApiAuthRecoveryHandler(recoverApiSession);
    restore();
    return () => {
      active = false;
      setApiAuthRecoveryHandler(null);
    };
  }, []);

  const login = async (email, password) => {
    const nextSession = await postAuth("auth-login", { email, password });
    const profile = await loadProfile(nextSession.access_token);
    storeSession(nextSession); setApiAccessToken(nextSession.access_token); setSession(nextSession); setUser(profile);
    return profile;
  };
  const register = async (payload) => { await postAuth("auth-register", payload); return login(payload.email, payload.password); };
  const refreshProfile = async () => {
    const validSession = await ensureSession(session || readStoredSession());
    if (!validSession?.access_token) throw new Error("Sessão expirada.");
    storeSession(validSession); setApiAccessToken(validSession.access_token); setSession(validSession);
    const profile = await loadProfile(validSession.access_token);
    setUser(profile);
    return profile;
  };
  const switchTenant = async (tenantId) => {
    const validSession = await ensureSession(session || readStoredSession());
    if (!validSession?.access_token) throw new Error("Sessão expirada.");
    storeSession(validSession); setApiAccessToken(validSession.access_token); setSession(validSession);
    if (!tenantId || tenantId === user?.tenant_id) return user;
    await postPlatform("/tenant-profile/switch", { tenant_id: tenantId }, validSession.access_token);
    const profile = await loadProfile(validSession.access_token);
    setUser(profile);
    return profile;
  };
  const logout = async () => { storeSession(null); setApiAccessToken(""); setSession(null); setUser(false); };

  return <AuthContext.Provider value={{ user, session, accessToken: session?.access_token || "", login, register, refreshProfile, switchTenant, logout, setUser }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
