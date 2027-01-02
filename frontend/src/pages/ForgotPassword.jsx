import { useState } from "react";
import { Link } from "react-router-dom";
import { AtrLogo } from "@/components/Brand";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${FUNCTIONS_BASE}/auth-password-reset-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalized }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "Não foi possível solicitar a redefinição.");
      setMessage(data?.message || "Se existir uma conta com esse e-mail, enviaremos as instruções de redefinição.");
    } catch (err) {
      setError(err?.message || "Não foi possível solicitar a redefinição.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8 grid-bg">
      <form onSubmit={submit} className="rise w-full max-w-md rounded-xl border border-border bg-card p-5 sm:p-8" data-testid="forgot-password-form">
        <Link to="/" className="inline-block"><AtrLogo variant="auto" /></Link>
        <h1 className="mt-8 font-display text-2xl font-bold tracking-tight sm:text-3xl">Recuperar senha</h1>
        <p className="mt-2 text-sm text-muted-foreground">Informe seu e-mail. Se ele estiver cadastrado, enviaremos um link seguro para criar uma nova senha.</p>

        <label htmlFor="reset-email" className="mt-7 block text-xs font-medium text-muted-foreground">E-mail</label>
        <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@empresa.com.br" className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary" />

        {error && <p role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">{message}</p>}

        <button type="submit" disabled={loading} className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {loading ? "Enviando…" : "Enviar link de redefinição"}
        </button>
        <p className="mt-5 text-center text-xs text-muted-foreground"><Link to="/login" className="font-medium text-primary">Voltar para o login</Link></p>
      </form>
    </div>
  );
}
