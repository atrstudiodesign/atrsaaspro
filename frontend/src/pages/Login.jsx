import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { AtrLogo } from "@/components/Brand";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user && user !== true) return <Navigate to="/app" replace />;

  const submit = async (e) => {
    e.preventDefault();

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError("Preencha e-mail e senha para entrar.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await login(normalizedEmail, password);
      navigate("/app", { replace: true });
    } catch (err) {
      setError(err?.message || "Não foi possível validar suas credenciais.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 grid-bg">
      <form
        onSubmit={submit}
        data-testid="login-form"
        className="rise w-full max-w-md rounded-xl border border-border bg-card p-8"
      >
        <Link to="/" className="inline-block" data-testid="login-logo-link">
          <AtrLogo />
        </Link>
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Entrar</h1>
        <p className="mt-2 text-sm text-muted-foreground">Acesse a operação completa da sua empresa.</p>

        <label htmlFor="login-email" className="mt-7 block text-xs font-medium text-muted-foreground">E-mail</label>
        <input
          id="login-email"
          data-testid="login-email-input"
          type="email"
          autoComplete="email"
          placeholder="voce@empresa.com.br"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary"
        />
        <label htmlFor="login-password" className="mt-4 block text-xs font-medium text-muted-foreground">Senha</label>
        <input
          id="login-password"
          data-testid="login-password-input"
          type="password"
          autoComplete="current-password"
          placeholder="Sua senha"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary"
        />

        {error && (
          <p data-testid="login-error" role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <button
          type="submit"
          data-testid="login-submit-button"
          disabled={loading}
          className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Validando acesso…" : "Entrar na plataforma"}
        </button>
        <p className="mt-5 text-center text-xs text-muted-foreground">
          Não tem conta?{" "}
          <Link to="/registrar" className="font-medium text-primary" data-testid="login-to-register">
            Criar empresa
          </Link>
        </p>
      </form>
    </div>
  );
}
