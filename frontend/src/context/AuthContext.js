import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { setApiAccessToken } from "@/lib/api";

const AuthContext = createContext(null);
const AUTH_BASE = "https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1";
const SESSION_KEY = "atr_saas_session";

async function postAuth(endpoint, payload, token = "") {
  let response;
  try {
    response = await fetch(`${AUTH_BASE}/${endpoint}`, {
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

function readStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function storeSession(session) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

async function loadProfile(accessToken) {
  return postAuth("auth-profile", {}, accessToken);
}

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

    const restore = async () => {
      const stored = readStoredSession();
      if (!stored) {
        setApiAccessToken("");
        if (active) setUser(false);
        return;
      }

      try {
        const validSession = await ensureSession(stored);
        if (!validSession) throw new Error("Sessão expirada.");
        const profile = await loadProfile(validSession.access_token);
        if (!active) return;
        storeSession(validSession);
        setApiAccessToken(validSession.access_token);
        setSession(validSession);
        setUser(profile);
      } catch (_) {
        storeSession(null);
        setApiAccessToken("");
        if (active) {
          setSession(null);
          setUser(false);
        }
      }
    };

    restore();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const nextSession = await postAuth("auth-login", { email, password });
    const profile = await loadProfile(nextSession.access_token);
    storeSession(nextSession);
    setApiAccessToken(nextSession.access_token);
    setSession(nextSession);
    setUser(profile);
    return profile;
  };

  const register = async (payload) => {
    await postAuth("auth-register", payload);
    return login(payload.email, payload.password);
  };

  const logout = async () => {
    storeSession(null);
    setApiAccessToken("");
    setSession(null);
    setUser(false);
  };

  const value = useMemo(
    () => ({ user, session, accessToken: session?.access_token || "", login, register, logout, setUser }),
    [user, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
