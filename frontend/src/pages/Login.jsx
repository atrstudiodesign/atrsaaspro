import { useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { AtrLogo } from "@/components/Brand";
import { BarChart3, FolderKanban, Users, Eye, EyeOff, ArrowRight } from "lucide-react";
import "./login-modern.css";

const safeNextPath = (value) => {
  if (!value || typeof value !== "string") return "";
  if (!value.startsWith("/app")) return "";
  if (value.startsWith("//") || value.includes("://")) return "";
  return value;
};

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const requestedNext = safeNextPath(params.get("next"));
  const fromAtrStudio = params.get("source") === "atrstudio";
  const resetSuccess = params.get("reset") === "success";

  const destinationFor = (profile) => {
    if (profile?.role === "client") return "/app/portal-cliente";
    return requestedNext || "/app";
  };

  if (user && user !== true) return <Navigate to={destinationFor(user)} replace />;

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
      const profile = await login(normalizedEmail, password);
      navigate(destinationFor(profile), { replace: true });
    } catch (err) {
      setError(err?.message || "Não foi possível validar suas credenciais.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="atr-login-page">
      <div className="atr-login-shell">
      <aside className="atr-login-intro" aria-label="ATR SaaS">
        <Link to="/" className="atr-login-brand"><AtrLogo /></Link>
        <div className="atr-login-intro-content"><span className="atr-login-pill">ATR SAAS PRO</span><h2>Sua operação,<br/><strong>mais organizada.</strong></h2><p>Clientes, projetos, financeiro e marketing em um só lugar para acompanhar o que importa.</p>
        <div className="atr-login-features"><div><Users size={20}/><span>Clientes e comercial</span></div><div><FolderKanban size={20}/><span>Projetos e tarefas</span></div><div><BarChart3 size={20}/><span>Métricas e resultados</span></div></div></div>
        <small>ATR Studio · Sua central de operações</small>
      </aside>
      <form
        onSubmit={submit}
        data-testid="login-form"
        className="atr-login-form"
      >
        <Link to="/" className="atr-login-mobile-brand" data-testid="login-logo-link">
          <AtrLogo />
        </Link>
        <h1 className="mt-8 font-display text-2xl font-bold tracking-tight sm:text-3xl">Bem-vindo de volta</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {fromAtrStudio ? "Acesse sua área do cliente ATR Studio pelo novo portal." : "Acesse a operação completa da sua empresa."}
        </p>
        {fromAtrStudio && (
          <p className="mt-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
            A Área do Cliente da ATR Studio agora faz parte do ATR SaaS Pro.
          </p>
        )}
        {resetSuccess && (
          <p className="mt-3 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground" role="status">
            Senha redefinida com sucesso. Entre com sua nova senha.
          </p>
        )}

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
        <div className="mt-4 flex items-center justify-between gap-3">
          <label htmlFor="login-password" className="block text-xs font-medium text-muted-foreground">Senha</label>
          <Link to="/esqueci-senha" className="text-xs font-medium text-primary hover:underline" data-testid="forgot-password-link">Esqueci minha senha</Link>
        </div>
        <div className="atr-login-password-wrap"><input
          id="login-password"
          data-testid="login-password-input"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Sua senha"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary"
        /><button type="button" className="atr-login-reveal" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>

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
          {loading ? "Validando acesso…" : fromAtrStudio ? "Entrar na Área do Cliente" : "Entrar na plataforma"} {!loading && <ArrowRight size={17} aria-hidden="true"/>}
        </button>
        {!fromAtrStudio && (
          <p className="mt-5 text-center text-xs text-muted-foreground">
            Não tem conta?{" "}
            <Link to="/registrar" className="font-medium text-primary" data-testid="login-to-register">
              Criar empresa
            </Link>
          </p>
        )}
      </form>
      </div>
    </div>
  );
}
