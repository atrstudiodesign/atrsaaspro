import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";

const nicheFields = {
  marketing: [["website","Website"],["instagram","Instagram"],["monthly_budget","Investimento mensal"]],
  engenharia: [["site_address","Endereço da obra"],["engineer","Engenheiro responsável"],["art_number","ART / documento técnico"]],
  industria: [["plant","Unidade / planta"],["technical_standard","Norma técnica"],["production_order","Ordem de produção"]],
  comercio: [["credit_limit","Limite de crédito"],["seller","Vendedor responsável"],["segment","Segmento"]],
  distribuicao: [["route","Rota"],["seller","Vendedor"],["credit_limit","Limite de crédito"]],
  financeiro: [["regime","Regime / perfil fiscal"],["contact","Contato principal"],["competence","Competência"]],
  locacao: [["deposit_policy","Política de caução"],["contact","Contato operacional"],["delivery_notes","Observações de entrega"]],
  servicos: [["service_location","Local de atendimento"],["contact","Contato operacional"],["sla","SLA acordado"]],
};

export default function Clientes() {
  const { user } = useAuth();
  const [items,setItems]=useState([]); const [query,setQuery]=useState(""); const [open,setOpen]=useState(false);
  const niche=user?.tenant?.niche_code || "servicos";
  const f=useForm({kind:"company",name:"",legal_name:"",tax_id:"",email:"",phone:"",whatsapp:"",tags:"",notes:"",niche_data:{}});
  const load=async()=>{try{const {data}=await http.get("/clients");setItems(Array.isArray(data)?data:[]);}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível carregar os clientes."));}};
  useEffect(()=>{load();},[]);
  const filtered=useMemo(()=>{const t=query.trim().toLowerCase();return items.filter(x=>!t||`${x.name} ${x.legal_name||""} ${x.tax_id||""} ${x.email||""} ${x.phone||""}`.toLowerCase().includes(t));},[items,query]);
  const setNiche=(key)=>(e)=>f.setForm(s=>({...s,niche_data:{...(s.niche_data||{}),[key]:e.target.value}}));
  const create=async(e)=>{e.preventDefault();try{await http.post("/clients",{...f.form,tags:String(f.form.tags||"").split(",").map(x=>x.trim()).filter(Boolean)});setOpen(false);f.reset();await load();toast.success("Cliente cadastrado");}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível cadastrar o cliente."));}};
  const remove=async(id)=>{try{await http.delete(`/clients/${id}`);setItems(s=>s.filter(x=>x.id!==id));toast.success("Cliente removido");}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível remover o cliente."));}};
  return <div className="rise space-y-6" data-testid="clientes-page">
    <PageHeader title="Clientes" subtitle="Cadastro centralizado, isolado por empresa e adaptado ao nicho do negócio." action={<button onClick={()=>setOpen(true)} data-testid="new-client-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus size={15}/> Novo cliente</button>} />
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Clientes</p><p className="mt-2 font-display text-2xl font-bold">{items.length}</p></div><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Com WhatsApp</p><p className="mt-2 font-display text-2xl font-bold">{items.filter(x=>x.whatsapp).length}</p></div><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Nicho ativo</p><p className="mt-2 text-sm font-semibold capitalize">{niche}</p></div></div>
    <div className="rounded-xl border border-border bg-card p-3"><div className="relative max-w-md"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar cliente, documento, e-mail ou telefone" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" data-testid="clients-search"/></div></div>
    <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[.06em] text-muted-foreground"><th className="px-5 py-3">Cliente</th><th className="px-5 py-3">Documento</th><th className="px-5 py-3">Contato</th><th className="px-5 py-3">Tags</th><th className="px-5 py-3"></th></tr></thead><tbody>{filtered.map(x=><tr key={x.id} className="border-b border-border/60 last:border-0"><td className="px-5 py-3.5"><p className="font-semibold">{x.name}</p><p className="text-xs text-muted-foreground">{x.legal_name||x.kind}</p></td><td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{x.tax_id||"—"}</td><td className="px-5 py-3.5"><p>{x.email||"—"}</p><p className="text-xs text-muted-foreground">{x.whatsapp||x.phone||"—"}</p></td><td className="px-5 py-3.5 text-xs text-muted-foreground">{(x.tags||[]).join(", ")||"—"}</td><td className="px-5 py-3.5 text-right"><button onClick={()=>remove(x.id)} className="text-muted-foreground hover:text-destructive" data-testid={`client-delete-${x.id}`}><Trash2 size={15}/></button></td></tr>)}{filtered.length===0&&<tr><td colSpan="5" className="px-5 py-12 text-center text-muted-foreground"><UsersRound size={20} className="mx-auto mb-2"/>Nenhum cliente encontrado.</td></tr>}</tbody></table></div>
    <Modal open={open} onClose={()=>setOpen(false)} title="Novo cliente" onSubmit={create} testId="client-modal">
      <Field label="Tipo"><select value={f.form.kind} onChange={f.set("kind")} className={inputCls}><option value="company">Empresa</option><option value="person">Pessoa física</option></select></Field>
      <Field label="Nome / nome fantasia"><input required value={f.form.name} onChange={f.set("name")} className={inputCls}/></Field>
      <Field label="Razão social"><input value={f.form.legal_name} onChange={f.set("legal_name")} className={inputCls}/></Field>
      <Field label="CPF / CNPJ / NIF"><input value={f.form.tax_id} onChange={f.set("tax_id")} className={inputCls}/></Field>
      <Field label="E-mail"><input type="email" value={f.form.email} onChange={f.set("email")} className={inputCls}/></Field>
      <Field label="Telefone"><input value={f.form.phone} onChange={f.set("phone")} className={inputCls}/></Field>
      <Field label="WhatsApp"><input value={f.form.whatsapp} onChange={f.set("whatsapp")} className={inputCls}/></Field>
      <Field label="Tags"><input value={f.form.tags} onChange={f.set("tags")} placeholder="vip, recorrente, indicação" className={inputCls}/></Field>
      {(nicheFields[niche]||nicheFields.servicos).map(([key,label])=><Field key={key} label={label}><input value={f.form.niche_data?.[key]||""} onChange={setNiche(key)} className={inputCls}/></Field>)}
      <Field label="Observações" span><textarea rows="4" value={f.form.notes} onChange={f.set("notes")} className={inputCls}/></Field>
    </Modal>
  </div>;
}
