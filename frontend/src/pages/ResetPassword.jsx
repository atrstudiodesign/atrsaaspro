import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AtrLogo } from "@/components/Brand";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";

function readRecoveryToken() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return hash.get("access_token") || "";
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const token = useMemo(readRecoveryToken, []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(token ? "" : "Este link de redefinição é inválido ou expirou.");

  const submit = async (event) => {
    event.preventDefault();
    if (!token) return;
    if (password !== confirm) {
      setError("As senhas não conferem.");
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("Use pelo menos 8 caracteres, com letra e número.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${FUNCTIONS_BASE}/auth-password-reset-confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "Não foi possível redefinir a senha.");
      window.history.replaceState(null, "", window.location.pathname);
      navigate("/login?reset=success", { replace: true });
    } catch (err) {
      setError(err?.message || "Não foi possível redefinir a senha.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 grid-bg">
      <form onSubmit={submit} className="rise w-full max-w-md rounded-xl border border-border bg-card p-5 sm:p-8" data-testid="reset-password-form">
        <Link to="/" className="inline-block"><AtrLogo variant="auto" /></Link>
        <h1 className="mt-8 font-display text-2xl font-bold tracking-tight sm:text-3xl">Criar nova senha</h1>
        <p className="mt-2 text-sm text-muted-foreground">Defina uma nova senha segura para sua conta ATR SaaS Pro.</p>

        <label htmlFor="new-password" className="mt-7 block text-xs font-medium text-muted-foreground">Nova senha</label>
        <input id="new-password" type="password" autoComplete="new-password" required disabled={!token} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary" />
        <label htmlFor="confirm-password" className="mt-4 block text-xs font-medium text-muted-foreground">Confirmar nova senha</label>
        <input id="confirm-password" type="password" autoComplete="new-password" required disabled={!token} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary" />

        {error && <p role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

        <button type="submit" disabled={loading || !token} className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {loading ? "Salvando…" : "Salvar nova senha"}
        </button>
        <p className="mt-5 text-center text-xs text-muted-foreground"><Link to="/login" className="font-medium text-primary">Voltar para o login</Link></p>
      </form>
    </div>
  );
}
