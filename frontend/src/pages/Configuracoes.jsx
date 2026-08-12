import { useState } from "react";
import { toast } from "sonner";
import { Building2, KeyRound, Palette } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { inputCls, PageHeader, useForm } from "@/components/ui-kit";

export default function Configuracoes() {
  const { user, setUser } = useAuth();
  const { theme, toggle } = useTheme();
  const [company, setCompany] = useState(user?.tenant_name || "");
  const pw = useForm({ current_password: "", new_password: "" });

  const saveCompany = async (e) => {
    e.preventDefault();
    try {
      const { data } = await http.put("/settings/company", { name: company });
      setUser(data);
      toast.success("Empresa atualizada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    try {
      await http.put("/settings/password", pw.form);
      pw.reset();
      toast.success("Senha alterada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  return (
    <div data-testid="configuracoes-page" className="rise max-w-3xl space-y-7">
      <PageHeader title="Configurações" subtitle="Dados da empresa, segurança e aparência." />

      <form onSubmit={saveCompany} className="rounded-lg border border-border bg-card p-6" data-testid="company-form">
        <div className="flex items-center gap-2">
          <Building2 size={16} className="text-primary" />
          <p className="font-display text-base font-semibold tracking-tight">Empresa</p>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Este é o ambiente isolado da sua empresa. Todos os dados são exclusivos deste espaço.
        </p>
        <label className="mt-5 block text-xs font-medium text-muted-foreground">Nome da empresa</label>
        <input value={company} onChange={(e) => setCompany(e.target.value)} required className={inputCls} data-testid="company-name-input" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-border bg-secondary/50 p-3">
            <p className="text-[11px] text-muted-foreground">Usuário</p>
            <p className="text-sm font-medium">{user?.name}</p>
          </div>
          <div className="rounded-md border border-border bg-secondary/50 p-3">
            <p className="text-[11px] text-muted-foreground">E-mail / perfil</p>
            <p className="text-sm font-medium">{user?.email} · {user?.role}</p>
          </div>
        </div>
        <button className="mt-5 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90" data-testid="company-save-button">
          Salvar empresa
        </button>
      </form>

      <form onSubmit={savePassword} className="rounded-lg border border-border bg-card p-6" data-testid="password-form">
        <div className="flex items-center gap-2">
          <KeyRound size={16} className="text-primary" />
          <p className="font-display text-base font-semibold tracking-tight">Segurança</p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Senha atual</span>
            <input type="password" required value={pw.form.current_password} onChange={pw.set("current_password")} className={inputCls} data-testid="current-password-input" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Nova senha (mín. 6)</span>
            <input type="password" required minLength={6} value={pw.form.new_password} onChange={pw.set("new_password")} className={inputCls} data-testid="new-password-input" />
          </label>
        </div>
        <button className="mt-5 rounded-md border border-border px-5 py-2 text-sm font-semibold transition-colors hover:bg-secondary" data-testid="password-save-button">
          Alterar senha
        </button>
      </form>

      <div className="rounded-lg border border-border bg-card p-6">
        <div className="flex items-center gap-2">
          <Palette size={16} className="text-primary" />
          <p className="font-display text-base font-semibold tracking-tight">Aparência</p>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Tema atual: <span className="font-medium text-foreground">{theme === "dark" ? "escuro" : "claro"}</span>
        </p>
        <button onClick={toggle} data-testid="settings-theme-toggle"
          className="mt-4 rounded-md border border-border px-5 py-2 text-sm font-semibold transition-colors hover:bg-secondary">
          Alternar tema
        </button>
      </div>
    </div>
  );
}
