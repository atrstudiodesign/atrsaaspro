import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building2, KeyRound, Palette, ShieldCheck, UserRound, Moon, Sun, MapPin, BadgeCheck, Image, FileText } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { inputCls, PageHeader, useForm } from "@/components/ui-kit";
import { AtrLogo } from "@/components/Brand";
import IntegrationSettings from "@/components/IntegrationSettings";

const NICHES = [["servicos","Serviços"],["marketing","Marketing e agências"],["engenharia","Engenharia e obras"],["industria","Indústria"],["comercio","Comércio"],["distribuicao","Distribuidores"],["locacao","Locação"],["financeiro","Financeiro e consultoria"]];

export default function Configuracoes() {
  const { user, setUser } = useAuth();
  const { theme, toggle } = useTheme();
  const [company, setCompany] = useState({ name:"", niche_code:"servicos", legal_name:"", tax_id:"", phone:"", email:"", address:{ street:"", number:"", district:"", city:"", state:"", zip:"", country:"Brasil" }, brand:{ logo_url:"", document_footer:"", accent_color:"#00C853" }, settings:{ bank_details:"", document_notes:"" } });
  const [loading, setLoading] = useState(true);
  const pw = useForm({ current_password: "", new_password: "" });

  useEffect(() => {
    let active = true;
    http.get("/tenant-profile").then(({ data }) => {
      if (!active) return;
      setCompany({
        ...data,
        address: { street:"", number:"", district:"", city:"", state:"", zip:"", country:"Brasil", ...(data.address || {}) },
        brand: { logo_url:"", document_footer:"", accent_color:"#00C853", ...(data.brand || {}) },
        settings: { bank_details:"", document_notes:"", ...(data.settings || {}) },
      });
    }).catch((err) => {
      if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar os dados da empresa."));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const set = (key) => (event) => setCompany((state) => ({ ...state, [key]: event.target.value }));
  const setAddress = (key) => (event) => setCompany((state) => ({ ...state, address: { ...(state.address || {}), [key]: event.target.value } }));
  const setBrand = (key) => (event) => setCompany((state) => ({ ...state, brand: { ...(state.brand || {}), [key]: event.target.value } }));
  const setSettings = (key) => (event) => setCompany((state) => ({ ...state, settings: { ...(state.settings || {}), [key]: event.target.value } }));

  const saveCompany = async (event) => {
    event.preventDefault();
    try {
      const { data } = await http.put("/tenant-profile", company);
      setCompany(data);
      setUser({ ...user, tenant_name: data.name, tenant: data });
      toast.success("Empresa, marca e documentos atualizados");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar a empresa."));
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (pw.form.new_password.length < 6) return toast.error("A nova senha precisa ter pelo menos 6 caracteres.");
    try {
      await http.put("/settings/password", pw.form);
      pw.reset();
      toast.success("Senha alterada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível alterar a senha."));
    }
  };

  if (loading) return <div className="py-20 text-center text-sm text-muted-foreground">Carregando configurações…</div>;

  return (
    <div data-testid="configuracoes-page" className="rise space-y-6">
      <PageHeader title="Configurações" subtitle="Identidade, dados fiscais, nicho, documentos, integrações, acesso e preferências da empresa." />

      <form onSubmit={saveCompany} className="space-y-6" data-testid="company-form">
        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"><div><div className="flex items-center gap-2"><Building2 size={16} className="text-primary" /><p className="font-display text-base font-semibold">Empresa e documentos</p></div><p className="mt-1.5 text-sm text-muted-foreground">Esses dados alimentam propostas, OS, contratos, cobranças e o portal do cliente.</p></div><span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-primary/25 bg-primary/5 px-2 py-1 text-[10px] font-semibold text-primary"><ShieldCheck size={12} />Tenant isolado</span></div>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <label><span className="text-xs font-medium text-muted-foreground">Nome fantasia</span><input required value={company.name || ""} onChange={set("name")} className={inputCls} data-testid="settings-company-name" /></label>
            <label><span className="text-xs font-medium text-muted-foreground">Razão social</span><input value={company.legal_name || ""} onChange={set("legal_name")} className={inputCls} data-testid="settings-legal-name" /></label>
            <label><span className="text-xs font-medium text-muted-foreground">CNPJ / NIF / documento fiscal</span><input value={company.tax_id || ""} onChange={set("tax_id")} className={inputCls} data-testid="settings-tax-id" /></label>
            <label><span className="text-xs font-medium text-muted-foreground">Nicho principal</span><select value={company.niche_code || "servicos"} onChange={set("niche_code")} className={inputCls} data-testid="settings-niche">{NICHES.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label><span className="text-xs font-medium text-muted-foreground">Telefone / WhatsApp comercial</span><input value={company.phone || ""} onChange={set("phone")} className={inputCls} data-testid="settings-phone" /></label>
            <label><span className="text-xs font-medium text-muted-foreground">E-mail comercial</span><input type="email" value={company.email || ""} onChange={set("email")} className={inputCls} data-testid="settings-email" /></label>
          </div>
          <div className="mt-6 border-t border-border pt-5"><div className="flex items-center gap-2"><MapPin size={15} className="text-primary" /><p className="text-sm font-semibold">Endereço</p></div><div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4"><label className="xl:col-span-2"><span className="text-xs text-muted-foreground">Logradouro</span><input value={company.address?.street || ""} onChange={setAddress("street")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">Número</span><input value={company.address?.number || ""} onChange={setAddress("number")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">Bairro</span><input value={company.address?.district || ""} onChange={setAddress("district")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">CEP</span><input value={company.address?.zip || ""} onChange={setAddress("zip")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">Cidade</span><input value={company.address?.city || ""} onChange={setAddress("city")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">Estado</span><input value={company.address?.state || ""} onChange={setAddress("state")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">País</span><input value={company.address?.country || ""} onChange={setAddress("country")} className={inputCls} /></label></div></div>
        </section>

        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-2"><Image size={16} className="text-primary" /><p className="font-display text-base font-semibold">Marca da empresa</p></div>
          <p className="mt-1.5 text-sm text-muted-foreground">O ATR SAAS usa a identidade oficial ATR Studio na plataforma. Cada tenant pode definir a própria marca para portal e documentos.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <label className="md:col-span-2"><span className="text-xs text-muted-foreground">URL do logo para documentos/portal</span><input type="url" value={company.brand?.logo_url || ""} onChange={setBrand("logo_url")} placeholder="https://..." className={inputCls} data-testid="settings-logo-url" /></label>
            <label><span className="text-xs text-muted-foreground">Cor de destaque</span><div className="mt-1.5 flex gap-2"><input type="color" value={company.brand?.accent_color || "#00C853"} onChange={setBrand("accent_color")} className="h-10 w-14 rounded-md border border-input bg-background p-1" data-testid="settings-accent-color" /><input value={company.brand?.accent_color || "#00C853"} onChange={setBrand("accent_color")} className="h-10 flex-1 rounded-md border border-input bg-background px-3 font-mono text-xs" /></div></label>
            <label className="md:col-span-2 xl:col-span-3"><span className="text-xs text-muted-foreground">Rodapé dos documentos</span><input value={company.brand?.document_footer || ""} onChange={setBrand("document_footer")} placeholder="Endereço, site, telefone ou texto institucional" className={inputCls} data-testid="settings-document-footer" /></label>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center gap-2"><FileText size={16} className="text-primary" /><p className="font-display text-base font-semibold">Financeiro e documentos</p></div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label><span className="text-xs text-muted-foreground">Dados bancários / PIX</span><textarea rows="4" value={company.settings?.bank_details || ""} onChange={setSettings("bank_details")} className={inputCls} data-testid="settings-bank-details" /></label>
            <label><span className="text-xs text-muted-foreground">Observações padrão de propostas/OS</span><textarea rows="4" value={company.settings?.document_notes || ""} onChange={setSettings("document_notes")} className={inputCls} data-testid="settings-document-notes" /></label>
          </div>
          <button className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="company-save-button"><BadgeCheck size={15} />Salvar empresa, marca e documentos</button>
        </section>
      </form>

      <IntegrationSettings />

      <div className="grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
        <form onSubmit={savePassword} className="rounded-xl border border-border bg-card p-6" data-testid="password-form"><div className="flex items-center gap-2"><KeyRound size={16} className="text-primary" /><p className="font-display text-base font-semibold">Segurança</p></div><p className="mt-1.5 text-sm text-muted-foreground">Atualize a senha do usuário autenticado.</p><div className="mt-5 grid gap-3 md:grid-cols-2"><label><span className="text-xs text-muted-foreground">Senha atual</span><input type="password" autoComplete="current-password" required value={pw.form.current_password} onChange={pw.set("current_password")} className={inputCls} /></label><label><span className="text-xs text-muted-foreground">Nova senha</span><input type="password" autoComplete="new-password" minLength={6} required value={pw.form.new_password} onChange={pw.set("new_password")} className={inputCls} /></label></div><button className="mt-5 rounded-md border border-border px-5 py-2 text-sm font-semibold hover:bg-secondary">Alterar senha</button></form>
        <div className="rounded-xl border border-border bg-card p-6"><div className="flex items-center gap-2"><Palette size={16} className="text-primary" /><p className="font-display text-base font-semibold">Aparência</p></div><p className="mt-1.5 text-sm text-muted-foreground">Identidade oficial ATR Studio: grafite, branco e verdes #00C853 / #6EEB3B.</p><div className="mt-5 rounded-lg border border-border bg-secondary/35 p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2">{theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}<span className="text-sm font-semibold">Tema {theme === "dark" ? "escuro" : "claro"}</span></div><button onClick={toggle} type="button" className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-secondary" data-testid="settings-theme-toggle">Alternar</button></div></div><div className="mt-4 rounded-lg border border-border bg-[#050706] p-4 text-white"><AtrLogo subtitle="IDEIAS QUE VIRAM PRESENÇA" /></div></div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><UserRound size={14} /><p className="text-xs">Usuário</p></div><p className="mt-2 text-sm font-semibold">{user?.name || "—"}</p><p className="text-xs text-muted-foreground">{user?.email || "—"}</p></div><div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center gap-2 text-muted-foreground"><ShieldCheck size={14} /><p className="text-xs">Perfil</p></div><p className="mt-2 text-sm font-semibold">{user?.is_super_admin ? "Super Admin" : user?.role || "admin"}</p><p className="text-xs text-muted-foreground">{company.status || "active"}</p></div></div>
    </div>
  );
}
