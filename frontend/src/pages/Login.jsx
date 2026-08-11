import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Layers } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiError } from "@/lib/api";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@atrsaas.com");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user && user !== true) return <Navigate to="/app" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(email, password);
      navigate("/app");
    } catch (err) {
      setError(apiError(err.response?.data?.detail, err.message));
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
        <Link to="/" className="flex items-center gap-2" data-testid="login-logo-link">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-primary text-primary-foreground">
            <Layers size={17} />
          </div>
          <span className="font-display text-sm font-bold tracking-tight">ATR SAAS</span>
        </Link>
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Entrar</h1>
        <p className="mt-2 text-sm text-muted-foreground">Acesse a operação completa da sua empresa.</p>

        <label className="mt-7 block text-xs font-medium text-muted-foreground">E-mail</label>
        <input
          data-testid="login-email-input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary"
        />
        <label className="mt-4 block text-xs font-medium text-muted-foreground">Senha</label>
        <input
          data-testid="login-password-input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary"
        />

        {error && (
          <p data-testid="login-error" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <button
          data-testid="login-submit-button"
          disabled={loading}
          className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {loading ? "Entrando…" : "Entrar na plataforma"}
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
