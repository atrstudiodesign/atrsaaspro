import { FIDELITY_DISCLOSURE } from "@/lib/commercial-pricing.mjs";
import pages from "@/marketing-pages.json";
import { trackMarketing } from "@/lib/marketing-measurement.mjs";
import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { AtrLogo } from "@/components/Brand";
import { PUBLIC_NICHES, nicheProfile } from "@/lib/nicheProfiles";

const field = "mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", company: "", niche_code: "servicos", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const profile = useMemo(() => nicheProfile(form.niche_code), [form.niche_code]);
  if (user && user !== true) return <Navigate to="/app" replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const payload = { name: form.name.trim(), company: form.company.trim(), niche_code: form.niche_code, email: form.email.trim().toLowerCase(), password: form.password };
    if (!payload.name || !payload.company || !payload.email || !payload.password) return setError("Preencha todos os campos para criar a empresa.");
    if (payload.password.length < 8) return setError("A senha deve ter pelo menos 8 caracteres.");
    setLoading(true); setError("");
    try { await register(payload); try { trackMarketing(window, "sign_up", null, pages); } catch { /* optional measurement must not disrupt a successful signup */ } navigate("/app", { replace: true }); }
    catch (err) { setError(err?.message || "Não foi possível criar sua empresa."); }
    finally { setLoading(false); }
  };

  return <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10 grid-bg"><form onSubmit={submit} data-testid="register-form" className="rise w-full max-w-md rounded-xl border border-border bg-card p-8">
    <Link to="/" className="inline-block"><AtrLogo variant="auto" /></Link>
    <h1 className="mt-8 font-display text-3xl font-bold tracking-tight">Criar empresa</h1>
    <p className="mt-2 text-sm text-muted-foreground">Escolha sua operação. O ATR SAAS libera ferramentas específicas do nicho e mantém cada empresa totalmente isolada.</p>
    <label className="mt-7 block text-xs font-medium text-muted-foreground">Seu nome</label><input autoComplete="name" data-testid="register-name-input" value={form.name} onChange={set("name")} required className={field}/>
    <label className="mt-4 block text-xs font-medium text-muted-foreground">Nome da empresa</label><input autoComplete="organization" data-testid="register-company-input" value={form.company} onChange={set("company")} required className={field}/>
    <label className="mt-4 block text-xs font-medium text-muted-foreground">Nicho principal</label><select value={form.niche_code} onChange={set("niche_code")} className={field} data-testid="register-niche-select">{PUBLIC_NICHES.map(({code,name,tagline})=><option key={code} value={code}>{name} — {tagline}</option>)}</select>
    <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3" data-testid="register-niche-preview"><p className="text-xs font-semibold text-primary">{profile.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{profile.tagline}</p><p className="mt-2 text-[10px] text-muted-foreground">Foco: {profile.dashboardFocus.join(" · ")}</p></div>
    <label className="mt-4 block text-xs font-medium text-muted-foreground">E-mail</label><input autoComplete="email" data-testid="register-email-input" type="email" value={form.email} onChange={set("email")} required className={field}/>
    <label className="mt-4 block text-xs font-medium text-muted-foreground">Senha (mín. 8 caracteres)</label><input autoComplete="new-password" data-testid="register-password-input" type="password" value={form.password} onChange={set("password")} required minLength={8} className={field}/>
    {error&&<p data-testid="register-error" role="alert" className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
    <button type="submit" data-testid="register-submit-button" disabled={loading} className="mt-6 w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60">{loading?"Criando empresa…":"Começar 30 dias grátis"}</button>
    <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">Teste grátis por 30 dias para 1 usuário, com CRM, projetos e tarefas quando disponíveis no nicho. Sem cobrança automática. Após o prazo, escolha um plano para continuar.</p><p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">{FIDELITY_DISCLOSURE} <Link to="/assinaturas" className="underline">Política de assinaturas</Link>.</p>
    <p className="mt-5 text-center text-xs text-muted-foreground">Já tem conta? <Link to="/login" className="font-medium text-primary">Entrar</Link></p>
  </form></div>;
}
