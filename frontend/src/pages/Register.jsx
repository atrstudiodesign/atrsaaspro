import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { AtrLogo } from "@/components/Brand";
import { requestError } from "@/lib/api";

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

    const payload = {
      name: form.name.trim(),
      company: form.company.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
    };

    if (!payload.name || !payload.company || !payload.email || !payload.password) {
      setError("Preencha todos os campos para criar a empresa.");
      return;
    }
    if (payload.password.length < 6) {
      setError("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await register(payload);
      navigate("/app", { replace: true });
    } catch (err) {
      setError(requestError(err, "Não foi possível criar sua empresa."));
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
        <Link to="/" className="inline-block" data-testid="register-logo-link">
          <AtrLogo />
        </Link>
        <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Criar empresa</h1>
        <p className="mt-2 text-sm text-muted-foreground">Cada empresa tem seu próprio ambiente isolado.</p>

        <label htmlFor="register-name" className="mt-7 block text-xs font-medium text-muted-foreground">Seu nome</label>
        <input id="register-name" autoComplete="name" data-testid="register-name-input" value={form.name} onChange={set("name")} required className={field} />
        <label htmlFor="register-company" className="mt-4 block text-xs font-medium text-muted-foreground">Nome da empresa</label>
        <input id="register-company" autoComplete="organization" data-testid="register-company-input" value={form.company} onChange={set("company")} required className={field} />
        <label htmlFor="register-email" className="mt-4 block text-xs font-medium text-muted-foreground">E-mail</label>
        <input id="register-email" autoComplete="email" data-testid="register-email-input" type="email" value={form.email} onChange={set("email")} required className={field} />
        <label htmlFor="register-password" className="mt-4 block text-xs font-medium text-muted-foreground">Senha (mín. 6 caracteres)</label>
        <input id="register-password" autoComplete="new-password" data-testid="register-password-input" type="password" value={form.password} onChange={set("password")} required minLength={6} className={field} />

        {error && (
          <p data-testid="register-error" role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <button
          type="submit"
          data-testid="register-submit-button"
          disabled={loading}
          className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Criando empresa…" : "Começar agora"}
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
