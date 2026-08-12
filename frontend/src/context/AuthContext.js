import { createContext, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);
const AUTH_BASE = "https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1";
const USER_KEY = "atr_saas_user";

async function postAuth(endpoint, payload) {
  let response;
  try {
    response = await fetch(`${AUTH_BASE}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (_) {
    throw new Error("Não foi possível conectar ao serviço de autenticação.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || "Não foi possível autenticar.");
  return data;
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function storeUser(user) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const stored = readStoredUser();
    setUser(stored || false);
  }, []);

  const login = async (email, password) => {
    const data = await postAuth("auth-login", { email, password });
    const previous = readStoredUser();
    const sameEmail = previous?.email?.toLowerCase() === email.toLowerCase();
    const nextUser = {
      id: data?.user?.id,
      email: data?.user?.email || email,
      name: sameEmail ? previous.name : email.split("@")[0],
      tenant_name: sameEmail ? previous.tenant_name : "Minha empresa",
      role: "admin",
    };
    storeUser(nextUser);
    setUser(nextUser);
    return nextUser;
  };

  const register = async (payload) => {
    await postAuth("auth-register", payload);
    const data = await postAuth("auth-login", { email: payload.email, password: payload.password });
    const nextUser = {
      id: data?.user?.id,
      email: data?.user?.email || payload.email,
      name: payload.name,
      tenant_name: payload.company,
      role: "admin",
    };
    storeUser(nextUser);
    setUser(nextUser);
    return nextUser;
  };

  const logout = async () => {
    storeUser(null);
    setUser(false);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, setUser }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
