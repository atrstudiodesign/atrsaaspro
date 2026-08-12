import { useEffect, useState } from "react";
import { MessageCircle, Send, Settings2, ShieldCheck, Copy, LockKeyhole } from "lucide-react";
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
  const f = useForm({ phone_number_id: "", business_account_id: "", display_phone: "", access_token: "", verify_token: "", app_secret: "" });
  const canManage = Boolean(user?.is_super_admin || ["owner", "admin"].includes(user?.role) || user?.memberships?.some((item) => item.is_active !== false && ["owner", "admin"].includes(item.role)));

  const reload = async () => {
    try {
      const [statusRes, convRes] = await Promise.all([http.get("/whatsapp/status"), http.get("/whatsapp/conversations")]);
      setStatus(statusRes.data || { status: "disconnected" });
      setConvs(Array.isArray(convRes.data) ? convRes.data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o WhatsApp."));
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([http.get("/whatsapp/status"), http.get("/whatsapp/conversations")]).then(([statusRes, convRes]) => {
      if (!active) return;
      setStatus(statusRes.data || { status: "disconnected" });
      setConvs(Array.isArray(convRes.data) ? convRes.data : []);
    }).catch((err) => {
      if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o WhatsApp."));
    });
    return () => { active = false; };
  }, []);

  const openConv = async (conversation) => {
    setSelected(conversation);
    try {
      const { data } = await http.get(`/whatsapp/messages/${conversation.id}`);
      setMessages(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível abrir a conversa."));
    }
  };

  const configure = async (event) => {
    event.preventDefault();
    try {
      await http.post("/whatsapp/configure", f.form);
      setOpen(false);
      f.reset();
      await reload();
      toast.success("WhatsApp conectado com validação de webhook");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível conectar o WhatsApp."));
    }
  };

  const send = async (event) => {
    event.preventDefault();
    if (!selected || !body.trim()) return;
    try {
      await http.post("/whatsapp/send", { to: selected.wa_contact_id, contact_name: selected.contact_name, body: body.trim() });
      setBody("");
      await openConv(selected);
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Falha ao enviar mensagem."));
    }
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(WEBHOOK_URL);
      toast.success("URL do webhook copiada");
    } catch (_) {
      toast.error("Não foi possível copiar automaticamente.");
    }
  };

  return (
    <div className="rise space-y-6" data-testid="whatsapp-page">
      <PageHeader
        title="WhatsApp"
        subtitle="Meta WhatsApp Business Cloud API conectada ao CRM, clientes e atendimento, com histórico isolado por empresa."
        action={canManage ? <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="whatsapp-config-button"><Settings2 size={15} />{status.status === "connected" ? "Reconfigurar" : "Conectar WhatsApp"}</button> : null}
      />

      <div className="grid gap-3 lg:grid-cols-[1fr_1.25fr]">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><MessageCircle size={19} /></div><div><p className="text-sm font-semibold">{status.status === "connected" ? "WhatsApp conectado" : "WhatsApp ainda não conectado"}</p><p className="text-xs text-muted-foreground">{status.display_phone || "Meta WhatsApp Business Cloud API"}</p></div><span className={`ml-auto rounded-full border px-2 py-1 text-[11px] font-semibold ${status.status === "connected" ? "border-primary/30 bg-primary/5 text-primary" : "border-border text-muted-foreground"}`}>{status.status}</span></div>
          <div className="mt-4 flex items-center gap-2 rounded-md border border-border bg-secondary/30 p-3 text-xs text-muted-foreground"><ShieldCheck size={14} className={status.app_secret_configured ? "text-primary" : "text-amber-500"} /><span>{status.app_secret_configured ? "Webhooks protegidos com assinatura HMAC da Meta." : "Reconfigure informando o App Secret para validar a assinatura dos webhooks."}</span></div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center gap-2"><LockKeyhole size={15} className="text-primary" /><p className="text-sm font-semibold">Webhook seguro</p></div><p className="mt-1 text-xs text-muted-foreground">Cadastre esta URL no painel Meta e use o mesmo Verify Token informado na conexão.</p><div className="mt-3 flex gap-2"><code className="min-w-0 flex-1 truncate rounded-md border border-border bg-background px-3 py-2 text-[10px] text-muted-foreground">{WEBHOOK_URL}</code><button type="button" onClick={copyWebhook} className="flex h-9 w-9 items-center justify-center rounded-md border border-border hover:bg-secondary" aria-label="Copiar webhook" data-testid="whatsapp-copy-webhook"><Copy size={14} /></button></div></div>
      </div>

      <div className="grid min-h-[560px] overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[340px_1fr]">
        <aside className="border-r border-border"><div className="border-b border-border p-4"><p className="font-display font-semibold">Conversas</p><p className="text-xs text-muted-foreground">{convs.length} contatos</p></div><div className="max-h-[520px] divide-y divide-border overflow-y-auto">{convs.map((conversation) => <button type="button" key={conversation.id} onClick={() => openConv(conversation)} className={`w-full p-4 text-left hover:bg-secondary/50 ${selected?.id === conversation.id ? "bg-secondary" : ""}`} data-testid={`whatsapp-conversation-${conversation.id}`}><div className="flex justify-between gap-2"><p className="truncate text-sm font-semibold">{conversation.contact_name || conversation.wa_contact_id}</p>{conversation.unread_count > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{conversation.unread_count}</span>}</div><p className="mt-1 font-mono text-[11px] text-muted-foreground">{conversation.wa_contact_id}</p></button>)}{convs.length === 0 && <p className="p-8 text-center text-xs text-muted-foreground">Nenhuma conversa ainda.</p>}</div></aside>
        <section className="flex min-h-[560px] flex-col">{selected ? <><div className="border-b border-border p-4"><p className="font-semibold">{selected.contact_name || selected.wa_contact_id}</p><p className="text-xs text-muted-foreground">{selected.wa_contact_id}</p></div><div className="flex-1 space-y-3 overflow-y-auto bg-secondary/20 p-4">{messages.map((message) => <div key={message.id} className={`flex ${message.direction === "outbound" ? "justify-end" : "justify-start"}`}><div className={`max-w-[75%] rounded-xl border px-3 py-2 text-sm ${message.direction === "outbound" ? "border-primary/20 bg-primary/10" : "border-border bg-card"}`}><p>{message.body || `[${message.message_type}]`}</p><p className="mt-1 text-[9px] text-muted-foreground">{message.status}</p></div></div>)}</div><form onSubmit={send} className="flex gap-2 border-t border-border p-3"><input value={body} onChange={(event) => setBody(event.target.value)} placeholder="Digite uma mensagem" className="h-10 flex-1 rounded-md border border-input bg-background px-3 text-sm" data-testid="whatsapp-message-input" /><button className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-label="Enviar mensagem" data-testid="whatsapp-send-button"><Send size={16} /></button></form></> : <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Selecione uma conversa para visualizar.</div>}</section>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Conectar WhatsApp Cloud API" onSubmit={configure} testId="whatsapp-config-modal">
        <Field label="Phone Number ID"><input required value={f.form.phone_number_id} onChange={f.set("phone_number_id")} className={inputCls} data-testid="whatsapp-phone-id" /></Field>
        <Field label="Business Account ID"><input value={f.form.business_account_id} onChange={f.set("business_account_id")} className={inputCls} data-testid="whatsapp-business-id" /></Field>
        <Field label="Telefone exibido"><input value={f.form.display_phone} onChange={f.set("display_phone")} className={inputCls} data-testid="whatsapp-display-phone" /></Field>
        <Field label="Verify Token"><input required value={f.form.verify_token} onChange={f.set("verify_token")} className={inputCls} data-testid="whatsapp-verify-token" /></Field>
        <Field label="Meta App Secret" span><input type="password" autoComplete="off" required value={f.form.app_secret} onChange={f.set("app_secret")} className={inputCls} data-testid="whatsapp-app-secret" /></Field>
        <Field label="Access Token" span><textarea required rows="4" value={f.form.access_token} onChange={f.set("access_token")} className={inputCls} data-testid="whatsapp-access-token" /></Field>
        <div className="sm:col-span-2 rounded-md border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground"><ShieldCheck size={14} className="mr-1 inline text-primary" />Access Token, Verify Token e App Secret são enviados ao backend seguro; os segredos ficam referenciados no cofre do Supabase e não são devolvidos ao navegador.</div>
      </Modal>
    </div>
  );
}
