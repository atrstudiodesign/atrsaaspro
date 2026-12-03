import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, Link2, LockKeyhole, MessageCircle, RefreshCw, Send, Settings2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";

const WEBHOOK_URL = "https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/whatsapp-api/webhook";

export default function WhatsApp() {
  const { user } = useAuth();
  const [status, setStatus] = useState({ status: "disconnected" });
  const [convs, setConvs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selected, setSelected] = useState(null);
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [embedded, setEmbedded] = useState({ enabled: false, app_id: "", configuration_id: "", graph_version: "v26.0" });
  const signupDataRef = useRef(null);
  const oauthCodeRef = useRef("");
  const connectingRef = useRef(false);
  const f = useForm({ phone_number_id: "", business_account_id: "", display_phone: "", access_token: "", verify_token: "", app_secret: "" });
  const canManage = Boolean(user?.is_super_admin || ["owner", "admin"].includes(user?.role) || user?.memberships?.some((item) => item.is_active !== false && ["owner", "admin"].includes(item.role)));

  const reload = useCallback(async () => {
    try {
      const [statusRes, convRes, embeddedRes] = await Promise.all([http.get("/whatsapp/status"), http.get("/whatsapp/conversations"), http.get("/whatsapp-onboarding/config")]);
      setStatus(statusRes.data || { status: "disconnected" });
      setConvs(Array.isArray(convRes.data) ? convRes.data : []);
      setEmbedded(embeddedRes.data || { enabled: false, app_id: "", configuration_id: "", graph_version: "v26.0" });
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o WhatsApp.")); }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([http.get("/whatsapp/status"), http.get("/whatsapp/conversations"), http.get("/whatsapp-onboarding/config")]).then(([statusRes, convRes, embeddedRes]) => {
      if (!active) return;
      setStatus(statusRes.data || { status: "disconnected" });
      setConvs(Array.isArray(convRes.data) ? convRes.data : []);
      setEmbedded(embeddedRes.data || { enabled: false, app_id: "", configuration_id: "", graph_version: "v26.0" });
    }).catch((err) => { if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o WhatsApp.")); });
    return () => { active = false; };
  }, []);

  const openConv = async (conversation) => {
    setSelected(conversation);
    try {
      const { data } = await http.get(`/whatsapp/messages/${conversation.id}`);
      setMessages(Array.isArray(data) ? data : []);
      setConvs((list) => list.map((item) => item.id === conversation.id ? { ...item, unread_count: 0 } : item));
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível abrir a conversa.")); }
  };

  const configure = async (event) => {
    event.preventDefault();
    try {
      await http.post("/whatsapp/configure", f.form);
      setOpen(false); f.reset(); await reload();
      toast.success("Credenciais validadas na Meta e WhatsApp conectado");
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível validar a conexão com a Meta.")); }
  };

  const testConnection = async () => {
    setTesting(true);
    try { await http.post("/whatsapp/test", {}); await reload(); toast.success("Conexão com a Meta validada"); }
    catch (err) { await reload(); toast.error(apiError(err.response?.data?.error, "A Meta recusou a conexão configurada.")); }
    finally { setTesting(false); }
  };

  const send = async (event) => {
    event.preventDefault();
    if (!selected || !body.trim()) return;
    try {
      await http.post("/whatsapp/send", { to: selected.wa_contact_id, contact_name: selected.contact_name, client_id: selected.client_id || null, body: body.trim() });
      setBody(""); await openConv(selected);
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Falha ao enviar mensagem.")); }
  };

  const copyWebhook = async () => {
    try { await navigator.clipboard.writeText(WEBHOOK_URL); toast.success("URL do webhook copiada"); }
    catch (_) { toast.error("Não foi possível copiar automaticamente."); }
  };

  const completeEmbeddedSignup = useCallback(async () => {
    const data = signupDataRef.current;
    const code = oauthCodeRef.current;
    if (connectingRef.current || !code || !data?.waba_id || !data?.phone_number_id) return;
    connectingRef.current = true; setConnecting(true);
    try {
      await http.post("/whatsapp-onboarding/complete", { code, waba_id: data.waba_id, phone_number_id: data.phone_number_id, business_id: data.business_id || "" });
      signupDataRef.current = null; oauthCodeRef.current = "";
      await reload();
      toast.success("WhatsApp Business conectado pela Meta");
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível concluir o cadastro da Meta.")); }
    finally { connectingRef.current = false; setConnecting(false); }
  }, [reload]);

  useEffect(() => {
    const receiveMetaMessage = (event) => {
      if (!["https://www.facebook.com", "https://web.facebook.com"].includes(event.origin)) return;
      let payload = event.data;
      if (typeof payload === "string") { try { payload = JSON.parse(payload); } catch (_) { return; } }
      if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (payload.event === "FINISH") { signupDataRef.current = payload.data || null; completeEmbeddedSignup(); }
      else if (payload.event === "ERROR") toast.error(payload?.data?.error_message || "A Meta não concluiu o cadastro.");
    };
    window.addEventListener("message", receiveMetaMessage);
    return () => window.removeEventListener("message", receiveMetaMessage);
  }, [completeEmbeddedSignup]);

  const loadFacebookSdk = () => new Promise((resolve, reject) => {
    const init = () => {
      if (!window.FB) return reject(new Error("SDK da Meta indisponível."));
      window.FB.init({ appId: embedded.app_id, autoLogAppEvents: true, xfbml: false, version: embedded.graph_version || "v26.0" });
      resolve(window.FB);
    };
    if (window.FB) return init();
    const existing = document.getElementById("facebook-jssdk");
    window.fbAsyncInit = init;
    if (existing) return;
    const script = document.createElement("script");
    script.id = "facebook-jssdk"; script.async = true; script.defer = true; script.crossOrigin = "anonymous";
    script.src = "https://connect.facebook.net/pt_BR/sdk.js";
    script.onerror = () => reject(new Error("Não foi possível carregar o cadastro da Meta."));
    document.body.appendChild(script);
  });

  const connectWithMeta = async () => {
    if (!embedded.enabled || connectingRef.current) return;
    setConnecting(true);
    try {
      const FB = await loadFacebookSdk();
      setConnecting(false);
      FB.login((response) => {
        const code = response?.authResponse?.code || "";
        if (!code) { toast.error("Cadastro cancelado ou não autorizado na Meta."); return; }
        oauthCodeRef.current = code;
        completeEmbeddedSignup();
      }, { config_id: embedded.configuration_id, auth_type: "rerequest", response_type: "code", override_default_response_type: true });
    } catch (err) { setConnecting(false); toast.error(err?.message || "Não foi possível abrir o cadastro da Meta."); }
  };
  const connected = status.status === "connected";
  return (
    <div className="rise space-y-6" data-testid="whatsapp-page">
      <PageHeader title="WhatsApp" subtitle="Meta WhatsApp Business Cloud API conectada ao CRM, clientes, Help Desk e automações da empresa ativa." action={canManage ? <div className="flex flex-wrap gap-2">{status.phone_number_id && <button type="button" onClick={testConnection} disabled={testing} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50" data-testid="whatsapp-test-button"><RefreshCw size={15} className={testing ? "animate-spin" : ""} /> Testar</button>}{embedded.enabled && <button type="button" onClick={connectWithMeta} disabled={connecting} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50" data-testid="whatsapp-embedded-signup-button"><Link2 size={15} />{connecting ? "Conectando…" : status.phone_number_id ? "Reconectar com a Meta" : "Conectar com a Meta"}</button>}<button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-secondary" data-testid="whatsapp-config-button"><Settings2 size={15} />Configuração manual</button></div> : null} />
  <ModuleOverview cards={[["Conversas carregadas",countRows(convs)],["Conversa selecionada",selected?"Aberta":null],["Mensagens na conversa",selected?countRows(messages):null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>


      {canManage && <div className={`rounded-xl border p-4 ${embedded.enabled ? "border-primary/25 bg-primary/5" : "border-amber-500/25 bg-amber-500/5"}`}><p className="text-sm font-semibold">{embedded.enabled ? "Cadastro oficial da Meta disponível" : "Embedded Signup ainda não habilitado"}</p><p className="mt-1 text-xs text-muted-foreground">{embedded.enabled ? "Clique em Conectar com a Meta para escolher a empresa, a conta WhatsApp Business e o número sem copiar tokens manualmente." : "O Super Admin precisa informar App ID, Configuration ID v4, App Secret e Verify Token em Integrações. A configuração manual continua disponível como contingência."}</p></div>}

      <div className="grid gap-3 lg:grid-cols-[1fr_1.25fr]">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><MessageCircle size={19} /></div><div><p className="text-sm font-semibold">{connected ? "WhatsApp validado e conectado" : status.status === "error" ? "Falha na validação da Meta" : "WhatsApp ainda não conectado"}</p><p className="text-xs text-muted-foreground">{status.display_phone || "Meta WhatsApp Business Cloud API"}</p></div><span className={`ml-auto rounded-full border px-2 py-1 text-[11px] font-semibold ${connected ? "border-primary/30 bg-primary/5 text-primary" : status.status === "error" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-border text-muted-foreground"}`}>{status.status}</span></div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2"><div className="flex items-center gap-2 rounded-md border border-border bg-secondary/30 p-3 text-xs text-muted-foreground"><ShieldCheck size={14} className={status.app_secret_configured ? "text-primary" : "text-amber-500"} /><span>{status.app_secret_configured ? "Assinatura HMAC ativa" : "App Secret pendente"}</span></div><div className="flex items-center gap-2 rounded-md border border-border bg-secondary/30 p-3 text-xs text-muted-foreground"><CheckCircle2 size={14} className={connected ? "text-primary" : "text-muted-foreground"} /><span>{connected ? "Credenciais aceitas pela Meta" : "Teste do Graph API pendente"}</span></div></div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center gap-2"><LockKeyhole size={15} className="text-primary" /><p className="text-sm font-semibold">Webhook seguro</p></div><p className="mt-1 text-xs text-muted-foreground">Cadastre esta URL no painel Meta. O Verify Token é secreto e o POST é validado pelo App Secret.</p><div className="mt-3 flex gap-2"><code className="min-w-0 flex-1 truncate rounded-md border border-border bg-background px-3 py-2 text-[10px] text-muted-foreground">{WEBHOOK_URL}</code><button type="button" onClick={copyWebhook} className="flex h-9 w-9 items-center justify-center rounded-md border border-border hover:bg-secondary" aria-label="Copiar webhook" data-testid="whatsapp-copy-webhook"><Copy size={14} /></button></div></div>
      </div>

      <div className="grid min-h-[560px] overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[340px_1fr]">
        <aside className="border-r border-border"><div className="border-b border-border p-4"><p className="font-display font-semibold">Conversas</p><p className="text-xs text-muted-foreground">{convs.length} contatos · vínculo automático por telefone</p></div><div className="max-h-[520px] divide-y divide-border overflow-y-auto">{convs.map((conversation) => <button type="button" key={conversation.id} onClick={() => openConv(conversation)} className={`w-full p-4 text-left hover:bg-secondary/50 ${selected?.id === conversation.id ? "bg-secondary" : ""}`} data-testid={`whatsapp-conversation-${conversation.id}`}><div className="flex justify-between gap-2"><p className="truncate text-sm font-semibold">{conversation.contact_name || conversation.wa_contact_id}</p>{conversation.unread_count > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{conversation.unread_count}</span>}</div><div className="mt-1 flex items-center gap-2"><p className="font-mono text-[11px] text-muted-foreground">{conversation.wa_contact_id}</p>{conversation.client_id && <span title="Vinculado ao cadastro de clientes" className="inline-flex items-center gap-1 rounded border border-primary/20 bg-primary/5 px-1.5 py-0.5 text-[9px] text-primary"><Link2 size={9} /> Cliente</span>}</div></button>)}{convs.length === 0 && <p className="p-8 text-center text-xs text-muted-foreground">Nenhuma conversa ainda. Após o webhook ser ativado na Meta, mensagens recebidas aparecem aqui.</p>}</div></aside>
        <section className="flex min-h-[560px] flex-col">{selected ? <><div className="border-b border-border p-4"><div className="flex items-center gap-2"><p className="font-semibold">{selected.contact_name || selected.wa_contact_id}</p>{selected.client_id && <span className="rounded-md border border-primary/20 bg-primary/5 px-2 py-0.5 text-[9px] font-semibold text-primary">CLIENTE VINCULADO</span>}</div><p className="text-xs text-muted-foreground">{selected.wa_contact_id}</p></div><div className="flex-1 space-y-3 overflow-y-auto bg-secondary/20 p-4">{messages.map((message) => <div key={message.id} className={`flex ${message.direction === "outbound" ? "justify-end" : "justify-start"}`}><div className={`max-w-[75%] rounded-xl border px-3 py-2 text-sm ${message.direction === "outbound" ? "border-primary/20 bg-primary/10" : "border-border bg-card"}`}><p>{message.body || `[${message.message_type}]`}</p><p className="mt-1 text-[9px] text-muted-foreground">{message.status}</p></div></div>)}</div><form onSubmit={send} className="flex gap-2 border-t border-border p-3"><input value={body} onChange={(event) => setBody(event.target.value)} placeholder={connected ? "Digite uma mensagem" : "Conecte e valide o WhatsApp para enviar"} disabled={!connected} className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50" data-testid="whatsapp-message-input" /><button disabled={!connected || !body.trim()} className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-40" aria-label="Enviar mensagem" data-testid="whatsapp-send-button"><Send size={16} /></button></form></> : <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Selecione uma conversa para visualizar.</div>}</section>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Configuração manual do WhatsApp Cloud API" onSubmit={configure} testId="whatsapp-config-modal">
        <Field label="Phone Number ID"><input required value={f.form.phone_number_id} onChange={f.set("phone_number_id")} className={inputCls} data-testid="whatsapp-phone-id" /></Field>
        <Field label="Business Account ID"><input value={f.form.business_account_id} onChange={f.set("business_account_id")} className={inputCls} data-testid="whatsapp-business-id" /></Field>
        <Field label="Telefone exibido"><input value={f.form.display_phone} onChange={f.set("display_phone")} className={inputCls} data-testid="whatsapp-display-phone" /></Field>
        <Field label="Verify Token"><input required value={f.form.verify_token} onChange={f.set("verify_token")} className={inputCls} data-testid="whatsapp-verify-token" /></Field>
        <Field label="Meta App Secret" span><input type="password" autoComplete="off" required value={f.form.app_secret} onChange={f.set("app_secret")} className={inputCls} data-testid="whatsapp-app-secret" /></Field>
        <Field label="Access Token" span><textarea required rows="4" value={f.form.access_token} onChange={f.set("access_token")} className={inputCls} data-testid="whatsapp-access-token" /></Field>
        <div className="sm:col-span-2 rounded-md border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground"><ShieldCheck size={14} className="mr-1 inline text-primary" />Antes de salvar, o backend valida o Access Token + Phone Number ID diretamente na Meta. Os segredos ficam no cofre e nunca voltam para o navegador.</div>
      </Modal>
    </div>
  );
}
