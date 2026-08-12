import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Trash2, UsersRound, MapPin, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";

const fallbackFields = [
  { key: "service_location", label: "Local de atendimento", type: "text" },
  { key: "contact", label: "Contato operacional", type: "text" },
  { key: "sla", label: "SLA acordado", type: "text" },
];

function DynamicField({ field, value, onChange }) {
  const testId = `client-niche-${field.key}`;
  if (field.type === "textarea") {
    return <textarea rows="3" value={value || ""} onChange={onChange} className={inputCls} data-testid={testId} />;
  }
  if (field.type === "select") {
    return (
      <select value={value || ""} onChange={onChange} className={inputCls} data-testid={testId}>
        <option value="">Selecione…</option>
        {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }
  const type = field.type === "currency" || field.type === "number" ? "number" : field.type === "url" ? "url" : "text";
  return <input type={type} step={field.type === "currency" ? "0.01" : undefined} value={value || ""} onChange={onChange} className={inputCls} data-testid={testId} />;
}

export default function Clientes() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [niches, setNiches] = useState([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const niche = user?.tenant?.niche_code || "servicos";
  const f = useForm({
    kind: "company", name: "", legal_name: "", tax_id: "", email: "", phone: "", whatsapp: "", tags: "", notes: "",
    address: { street: "", number: "", district: "", city: "", state: "", zip: "", country: "Brasil" }, niche_data: {},
  });

  const reload = async () => {
    try {
      const { data } = await http.get("/clients");
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível carregar os clientes."));
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([http.get("/clients"), http.get("/niches")]).then(([clientsRes, nichesRes]) => {
      if (!active) return;
      setItems(Array.isArray(clientsRes.data) ? clientsRes.data : []);
      setNiches(Array.isArray(nichesRes.data) ? nichesRes.data : []);
    }).catch((err) => {
      if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o cadastro de clientes."));
    });
    return () => { active = false; };
  }, []);

  const nicheConfig = useMemo(() => niches.find((item) => item.code === niche), [niches, niche]);
  const clientFields = nicheConfig?.field_schema?.client_fields || fallbackFields;
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => !term || `${item.name} ${item.legal_name || ""} ${item.tax_id || ""} ${item.email || ""} ${item.phone || ""} ${item.whatsapp || ""}`.toLowerCase().includes(term));
  }, [items, query]);

  const setNiche = (key) => (event) => f.setForm((state) => ({ ...state, niche_data: { ...(state.niche_data || {}), [key]: event.target.value } }));
  const setAddress = (key) => (event) => f.setForm((state) => ({ ...state, address: { ...(state.address || {}), [key]: event.target.value } }));

  const create = async (event) => {
    event.preventDefault();
    try {
      await http.post("/clients", {
        ...f.form,
        tags: String(f.form.tags || "").split(",").map((item) => item.trim()).filter(Boolean),
      });
      setOpen(false);
      f.reset();
      await reload();
      toast.success("Cliente cadastrado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível cadastrar o cliente."));
    }
  };

  const remove = async (id) => {
    try {
      await http.delete(`/clients/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Cliente removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível remover o cliente."));
    }
  };

  return (
    <div className="rise space-y-6" data-testid="clientes-page">
      <PageHeader
        title="Clientes"
        subtitle="Cadastro detalhado, isolado por empresa e com campos definidos pelo nicho da operação."
        action={<button type="button" onClick={() => setOpen(true)} data-testid="new-client-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={15} /> Novo cliente</button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Clientes</p><p className="mt-2 font-display text-2xl font-bold">{items.length}</p></div>
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Com WhatsApp</p><p className="mt-2 font-display text-2xl font-bold">{items.filter((item) => item.whatsapp).length}</p></div>
        <div className="rounded-xl border border-border bg-card p-4"><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><SlidersHorizontal size={13} /> Perfil operacional</p><p className="mt-2 text-sm font-semibold">{nicheConfig?.name || niche}</p><p className="mt-1 text-[11px] text-muted-foreground">{clientFields.length} campos específicos ativos</p></div>
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <div className="relative max-w-md"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nome, documento, e-mail, telefone ou WhatsApp" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" data-testid="clients-search" /></div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[940px] text-sm" data-testid="clients-table">
          <thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[.06em] text-muted-foreground"><th className="px-5 py-3">Cliente</th><th className="px-5 py-3">Documento</th><th className="px-5 py-3">Contato</th><th className="px-5 py-3">Localidade</th><th className="px-5 py-3">Tags</th><th className="px-5 py-3" /></tr></thead>
          <tbody>
            {filtered.map((item) => <tr key={item.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5"><p className="font-semibold">{item.name}</p><p className="text-xs text-muted-foreground">{item.legal_name || (item.kind === "person" ? "Pessoa física" : "Empresa")}</p></td><td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{item.tax_id || "—"}</td><td className="px-5 py-3.5"><p>{item.email || "—"}</p><p className="text-xs text-muted-foreground">{item.whatsapp || item.phone || "—"}</p></td><td className="px-5 py-3.5 text-xs text-muted-foreground">{[item.address?.city, item.address?.state].filter(Boolean).join(" / ") || "—"}</td><td className="px-5 py-3.5 text-xs text-muted-foreground">{(item.tags || []).join(", ") || "—"}</td><td className="px-5 py-3.5 text-right"><button type="button" onClick={() => remove(item.id)} aria-label={`Excluir ${item.name}`} className="text-muted-foreground hover:text-destructive" data-testid={`client-delete-${item.id}`}><Trash2 size={15} /></button></td></tr>)}
            {filtered.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-muted-foreground"><UsersRound size={20} className="mx-auto mb-2" />Nenhum cliente encontrado.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Novo cliente" onSubmit={create} testId="client-modal">
        <Field label="Tipo"><select value={f.form.kind} onChange={f.set("kind")} className={inputCls} data-testid="client-kind"><option value="company">Empresa</option><option value="person">Pessoa física</option></select></Field>
        <Field label="Nome / nome fantasia"><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="client-name" /></Field>
        <Field label="Razão social"><input value={f.form.legal_name} onChange={f.set("legal_name")} className={inputCls} data-testid="client-legal-name" /></Field>
        <Field label="CPF / CNPJ / NIF"><input value={f.form.tax_id} onChange={f.set("tax_id")} className={inputCls} data-testid="client-tax-id" /></Field>
        <Field label="E-mail"><input type="email" value={f.form.email} onChange={f.set("email")} className={inputCls} data-testid="client-email" /></Field>
        <Field label="Telefone"><input value={f.form.phone} onChange={f.set("phone")} className={inputCls} data-testid="client-phone" /></Field>
        <Field label="WhatsApp"><input value={f.form.whatsapp} onChange={f.set("whatsapp")} className={inputCls} data-testid="client-whatsapp" /></Field>
        <Field label="Tags"><input value={f.form.tags} onChange={f.set("tags")} placeholder="vip, recorrente, indicação" className={inputCls} data-testid="client-tags" /></Field>

        <div className="sm:col-span-2 mt-2 flex items-center gap-2 border-t border-border pt-4"><MapPin size={14} className="text-primary" /><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Endereço</p></div>
        <Field label="Logradouro" span><input value={f.form.address?.street || ""} onChange={setAddress("street")} className={inputCls} data-testid="client-street" /></Field>
        <Field label="Número"><input value={f.form.address?.number || ""} onChange={setAddress("number")} className={inputCls} data-testid="client-number" /></Field>
        <Field label="Bairro"><input value={f.form.address?.district || ""} onChange={setAddress("district")} className={inputCls} data-testid="client-district" /></Field>
        <Field label="Cidade"><input value={f.form.address?.city || ""} onChange={setAddress("city")} className={inputCls} data-testid="client-city" /></Field>
        <Field label="Estado"><input value={f.form.address?.state || ""} onChange={setAddress("state")} className={inputCls} data-testid="client-state" /></Field>
        <Field label="CEP"><input value={f.form.address?.zip || ""} onChange={setAddress("zip")} className={inputCls} data-testid="client-zip" /></Field>
        <Field label="País"><input value={f.form.address?.country || ""} onChange={setAddress("country")} className={inputCls} data-testid="client-country" /></Field>

        <div className="sm:col-span-2 mt-2 flex items-center gap-2 border-t border-border pt-4"><SlidersHorizontal size={14} className="text-primary" /><div><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Campos do nicho</p><p className="mt-0.5 text-[11px] text-muted-foreground">{nicheConfig?.name || niche}</p></div></div>
        {clientFields.map((field) => <Field key={field.key} label={field.label} span={field.type === "textarea"}><DynamicField field={field} value={f.form.niche_data?.[field.key]} onChange={setNiche(field.key)} /></Field>)}
        <Field label="Observações" span><textarea rows="4" value={f.form.notes} onChange={f.set("notes")} className={inputCls} data-testid="client-notes" /></Field>
      </Modal>
    </div>
  );
}
