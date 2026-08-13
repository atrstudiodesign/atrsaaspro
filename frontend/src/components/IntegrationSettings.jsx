import { useEffect, useState } from "react";
import { CreditCard, MessageCircle, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { inputCls } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";

const statusLabel = (configured) => configured ? "Configurado" : "Pendente";

export default function IntegrationSettings() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [asaas, setAsaas] = useState({ environment: "sandbox", api_key: "", webhook_token: "", api_key_configured: false, webhook_token_configured: false });
  const [whatsapp, setWhatsapp] = useState({ phone_number_id: "", business_account_id: "", display_phone: "", graph_version: "v23.0", access_token: "", verify_token: "", app_secret: "", access_token_configured: false, verify_token_configured: false, app_secret_configured: false });

  useEffect(() => {
    let active = true;
    http.get("/integrations").then(({ data }) => {
      if (!active) return;
      if (data?.asaas) setAsaas((current) => ({ ...current, ...data.asaas, api_key: "", webhook_token: "" }));
      setWhatsapp((current) => ({ ...current, ...(data?.whatsapp || {}), access_token: "", verify_token: "", app_secret: "" }));
    }).catch((err) => {
      if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar as integrações."));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const saveAsaas = async (event) => {
    event.preventDefault();
    setSaving("asaas");
    try {
      const { data } = await http.put("/integrations/asaas", { environment: asaas.environment, api_key: asaas.api_key, webhook_token: asaas.webhook_token });
      setAsaas((current) => ({ ...current, ...(data?.asaas || {}), api_key: "", webhook_token: "" }));
      toast.success("Configuração do ASAAS salva com segurança");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível salvar o ASAAS."));
    } finally { setSaving(""); }
  };

  const saveWhatsapp = async (event) => {
    event.preventDefault();
    setSaving("whatsapp");
    try {
      const { data } = await http.put("/integrations/whatsapp", { phone_number_id: whatsapp.phone_number_id, business_account_id: whatsapp.business_account_id, display_phone: whatsapp.display_phone, graph_version: whatsapp.graph_version, access_token: whatsapp.access_token, verify_token: whatsapp.verify_token, app_secret: whatsapp.app_secret });
      setWhatsapp((current) => ({ ...current, ...(data?.whatsapp || {}), access_token: "", verify_token: "", app_secret: "" }));
      toast.success("Credenciais do WhatsApp salvas com segurança");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível salvar o WhatsApp."));
    } finally { setSaving(""); }
  };

  if (loading) return <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Carregando integrações…</div>;

  return (
    <section className="space-y-4" data-testid="integration-settings">
      <div><h2 className="font-display text-lg font-bold">Integrações</h2><p className="mt-1 text-sm text-muted-foreground">Credenciais ficam protegidas no cofre do backend e nunca retornam para o navegador depois de salvas.</p></div>

      <div className={`grid gap-4 ${user?.is_super_admin ? "xl:grid-cols-2" : "xl:grid-cols-1"}`}>
        {user?.is_super_admin && <form onSubmit={saveAsaas} className="rounded-xl border border-border bg-card p-6" data-testid="asaas-settings-form">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2"><CreditCard size={17} className="text-primary"/><div><p className="font-display text-base font-semibold">ASAAS — cobrança da plataforma</p><p className="text-xs text-muted-foreground">Gateway global do ATR SAAS para planos, PIX, boleto, cartão e assinaturas.</p></div></div>
            <span className="rounded-full border border-border bg-secondary/40 px-2.5 py-1 text-[10px] font-semibold">{statusLabel(asaas.api_key_configured)}</span>
          </div>
          <div className="mt-5 grid gap-4">
            <label><span className="text-xs text-muted-foreground">Ambiente</span><select value={asaas.environment || "sandbox"} onChange={(e)=>setAsaas((s)=>({...s,environment:e.target.value}))} className={inputCls}><option value="sandbox">Sandbox</option><option value="production">Produção</option></select></label>
            <label><span className="text-xs text-muted-foreground">API Key</span><input type="password" autoComplete="off" value={asaas.api_key} onChange={(e)=>setAsaas((s)=>({...s,api_key:e.target.value}))} placeholder={asaas.api_key_configured ? "Chave já salva — digite para substituir" : "$aact_..."} className={inputCls} data-testid="asaas-api-key" /></label>
            <label><span className="text-xs text-muted-foreground">Token do webhook</span><input type="password" autoComplete="off" value={asaas.webhook_token} onChange={(e)=>setAsaas((s)=>({...s,webhook_token:e.target.value}))} placeholder={asaas.webhook_token_configured ? "Token já salvo — digite para substituir" : "Token secreto do webhook"} className={inputCls} /></label>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck size={13}/>Configuração global visível somente ao Super Admin. A chave fica no Vault.</div>
          <button disabled={saving==="asaas"} className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60" data-testid="asaas-save-button"><Save size={14}/>{saving==="asaas"?"Salvando…":"Salvar ASAAS"}</button>
        </form>}

        <form onSubmit={saveWhatsapp} className="rounded-xl border border-border bg-card p-6" data-testid="whatsapp-settings-form">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2"><MessageCircle size={17} className="text-primary"/><div><p className="font-display text-base font-semibold">WhatsApp Cloud API</p><p className="text-xs text-muted-foreground">Credenciais específicas desta empresa. Preencha quando o número oficial estiver disponível.</p></div></div>
            <span className="rounded-full border border-border bg-secondary/40 px-2.5 py-1 text-[10px] font-semibold">{statusLabel(whatsapp.access_token_configured && whatsapp.verify_token_configured && whatsapp.app_secret_configured)}</span>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label><span className="text-xs text-muted-foreground">Phone Number ID</span><input value={whatsapp.phone_number_id || ""} onChange={(e)=>setWhatsapp((s)=>({...s,phone_number_id:e.target.value}))} className={inputCls} /></label>
            <label><span className="text-xs text-muted-foreground">WhatsApp Business Account ID</span><input value={whatsapp.business_account_id || ""} onChange={(e)=>setWhatsapp((s)=>({...s,business_account_id:e.target.value}))} className={inputCls} /></label>
            <label><span className="text-xs text-muted-foreground">Número exibido</span><input value={whatsapp.display_phone || ""} onChange={(e)=>setWhatsapp((s)=>({...s,display_phone:e.target.value}))} placeholder="+55 11 99999-9999" className={inputCls} /></label>
            <label><span className="text-xs text-muted-foreground">Graph API</span><input value={whatsapp.graph_version || "v23.0"} onChange={(e)=>setWhatsapp((s)=>({...s,graph_version:e.target.value}))} className={inputCls} /></label>
            <label className="md:col-span-2"><span className="text-xs text-muted-foreground">Access Token</span><input type="password" autoComplete="off" value={whatsapp.access_token} onChange={(e)=>setWhatsapp((s)=>({...s,access_token:e.target.value}))} placeholder={whatsapp.access_token_configured ? "Token já salvo — digite para substituir" : "Access Token da Meta"} className={inputCls} /></label>
            <label><span className="text-xs text-muted-foreground">Verify Token</span><input type="password" autoComplete="off" value={whatsapp.verify_token} onChange={(e)=>setWhatsapp((s)=>({...s,verify_token:e.target.value}))} placeholder={whatsapp.verify_token_configured ? "Token já salvo" : "Token de verificação"} className={inputCls} /></label>
            <label><span className="text-xs text-muted-foreground">Meta App Secret</span><input type="password" autoComplete="off" value={whatsapp.app_secret} onChange={(e)=>setWhatsapp((s)=>({...s,app_secret:e.target.value}))} placeholder={whatsapp.app_secret_configured ? "Secret já salvo" : "App Secret"} className={inputCls} /></label>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck size={13}/>Salvar não dispara teste nem envia mensagens. Apenas prepara a conexão com segurança.</div>
          <button disabled={saving==="whatsapp"} className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60" data-testid="whatsapp-save-button"><Save size={14}/>{saving==="whatsapp"?"Salvando…":"Salvar WhatsApp"}</button>
        </form>
      </div>
    </section>
  );
}
