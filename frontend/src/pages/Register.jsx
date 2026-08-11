import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Layers } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiError } from "@/lib/api";

const field =
  "mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", company: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user && user !== true) return <Navigate to="/app" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await register(form);
      navigate("/app");
    } catch (err) {
      setError(apiError(err.response?.data?.detail, err.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10 grid-bg">
      <form
        onSubmit={submit}
        data-testid="register-form"
        className="rise w-full max-w-md rounded-xl border border-border bg-card p-8"
      >
        <Link to="/" className="flex items-center gap-2" data-testid="register-logo-link">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-primary text-primary-foreground">
            <Layers size={17} />
          </div>
          <span className="font-display text-sm font-bold tracking-tight">ATR SAAS</span>
        </Link>
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Criar empresa</h1>
        <p className="mt-2 text-sm text-muted-foreground">Cada empresa tem seu próprio ambiente isolado.</p>

        <label className="mt-7 block text-xs font-medium text-muted-foreground">Seu nome</label>
        <input data-testid="register-name-input" value={form.name} onChange={set("name")} required className={field} />
        <label className="mt-4 block text-xs font-medium text-muted-foreground">Nome da empresa</label>
        <input data-testid="register-company-input" value={form.company} onChange={set("company")} required className={field} />
        <label className="mt-4 block text-xs font-medium text-muted-foreground">E-mail</label>
        <input data-testid="register-email-input" type="email" value={form.email} onChange={set("email")} required className={field} />
        <label className="mt-4 block text-xs font-medium text-muted-foreground">Senha (mín. 6 caracteres)</label>
        <input data-testid="register-password-input" type="password" value={form.password} onChange={set("password")} required minLength={6} className={field} />

        {error && (
          <p data-testid="register-error" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <button
          data-testid="register-submit-button"
          disabled={loading}
          className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {loading ? "Criando…" : "Começar agora"}
        </button>
        <p className="mt-5 text-center text-xs text-muted-foreground">
          Já tem conta?{" "}
          <Link to="/login" className="font-medium text-primary" data-testid="register-to-login">
            Entrar
          </Link>
        </p>
      </form>
    </div>
  );
}
