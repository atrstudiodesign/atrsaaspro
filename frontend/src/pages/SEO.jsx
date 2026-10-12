import { useEffect, useMemo, useState } from "react";
import { Search, Plus, RefreshCw, Globe2, Gauge, FileSearch, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { PageHeader, Modal, Field, inputCls, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const blank={client_id:"",name:"",domain:"",status:"active",gsc_property:"",ga4_property:"",target_keywords:"",audit_score:0,indexed_pages:0,issues:""};
const scoreTone=(score)=>Number(score)>=80?"text-primary":Number(score)>=60?"text-amber-500":"text-destructive";

export default function SEO(){
 const {user}=useAuth();const [items,setItems]=useState([]),[clients,setClients]=useState([]),[query,setQuery]=useState(""),[open,setOpen]=useState(false),[editing,setEditing]=useState(null),[loading,setLoading]=useState(true);
 const f=useForm(blank);
 const load=async()=>{setLoading(true);try{const [a,b]=await Promise.all([http.get("/growth/seo-sites"),http.get("/clients")]);setItems(a.data||[]);setClients(b.data||[])}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível carregar SEO."))}finally{setLoading(false)}};
 useEffect(()=>{load()},[]);
 const filtered=useMemo(()=>{const q=query.trim().toLowerCase();return items.filter(x=>!q||`${x.name} ${x.domain} ${x.clients?.name||""}`.toLowerCase().includes(q))},[items,query]);
 const openCreate=()=>{setEditing(null);f.reset();setOpen(true)};
 const openEdit=(x)=>{setEditing(x.id);f.setForm({...blank,...x,target_keywords:(x.target_keywords||[]).join(", "),issues:Array.isArray(x.issues)?x.issues.map(i=>typeof i==="string"?i:i?.title||JSON.stringify(i)).join("\n"):String(x.issues||"")});setOpen(true)};
 const save=async(e)=>{e.preventDefault();const payload={...f.form,target_keywords:String(f.form.target_keywords||"").split(",").map(x=>x.trim()).filter(Boolean),issues:String(f.form.issues||"").split("\n").map(x=>x.trim()).filter(Boolean),audit_score:Number(f.form.audit_score)||0,indexed_pages:Number(f.form.indexed_pages)||0,client_id:f.form.client_id||null,last_audit_at:new Date().toISOString()};try{if(editing)await http.put(`/growth/seo-sites/${editing}`,payload);else await http.post("/growth/seo-sites",payload);toast.success(editing?"SEO atualizado":"Site adicionado ao SEO");setOpen(false);setEditing(null);f.reset();await load()}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível salvar."))}};
 const remove=async(id)=>{if(!window.confirm("Excluir este site do módulo SEO?"))return;try{await http.delete(`/growth/seo-sites/${id}`);toast.success("Registro removido");await load()}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível excluir."))}};
 const totalIssues=items.reduce((s,x)=>s+(Array.isArray(x.issues)?x.issues.length:0),0),avg=items.length?items.reduce((s,x)=>s+Number(x.audit_score||0),0)/items.length:0;
 return <div className="rise space-y-6">
  <PageHeader title="SEO" subtitle="Sites, Search Console, indexação, palavras-chave, auditorias e pendências por cliente." action={<button onClick={openCreate} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus size={14}/>Novo site</button>}/>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   {[["Sites monitorados",items.length,Globe2],["Score médio",avg.toFixed(0),Gauge],["Páginas indexadas",items.reduce((s,x)=>s+Number(x.indexed_pages||0),0),FileSearch],["Pendências",totalIssues,AlertTriangle]].map(([label,value,Icon])=><div key={label} className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground">{label}</p><Icon size={15} className="text-primary"/></div><p className="mt-2 font-display text-2xl font-bold">{value}</p></div>)}
  </div>
  <section className="rounded-xl border border-border bg-card">
   <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-display font-semibold">Monitoramento SEO</h2><p className="text-xs text-muted-foreground">Atualize auditorias e associe propriedades Google quando disponíveis.</p></div><div className="flex gap-2"><div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar site" className="h-9 w-56 rounded-md border border-input bg-background pl-8 pr-3 text-xs"/></div><button onClick={load} className="flex h-9 w-9 items-center justify-center rounded-md border border-border"><RefreshCw size={14}/></button></div></div>
   <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[10px] uppercase tracking-[.08em] text-muted-foreground"><th className="px-4 py-3">Site</th><th className="px-4 py-3">Cliente</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Indexação</th><th className="px-4 py-3">Google</th><th className="px-4 py-3 text-right">Ações</th></tr></thead><tbody>
    {filtered.map(x=><tr key={x.id} className="border-b border-border/60"><td className="px-4 py-3"><p className="font-semibold">{x.name}</p><a href={x.domain.startsWith("http")?x.domain:`https://${x.domain}`} target="_blank" rel="noreferrer" className="text-xs text-primary">{x.domain}</a></td><td className="px-4 py-3 text-xs text-muted-foreground">{x.clients?.name||"Sem cliente"}</td><td className={"px-4 py-3 font-mono font-semibold "+scoreTone(x.audit_score)}>{Number(x.audit_score||0).toFixed(0)}/100</td><td className="px-4 py-3 text-xs">{Number(x.indexed_pages||0)} páginas<br/><span className="text-muted-foreground">{Array.isArray(x.issues)?x.issues.length:0} pendência(s)</span></td><td className="px-4 py-3 text-xs text-muted-foreground"><p>GSC: {x.gsc_property?"configurado":"pendente"}</p><p>GA4: {x.ga4_property?"configurado":"pendente"}</p></td><td className="px-4 py-3"><RecordActions testIdPrefix={`seo-${x.id}`} title={x.name} text={`${x.domain} · score ${x.audit_score}/100 · ${x.indexed_pages} páginas indexadas`} onEdit={()=>openEdit(x)} onDelete={()=>remove(x.id)} document={{type:"RELATÓRIO SEO",number:String(x.id).slice(0,8).toUpperCase(),title:x.name,subtitle:x.domain,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Cliente",value:x.clients?.name||"Não vinculado"},{label:"Score",value:`${x.audit_score}/100`},{label:"Páginas indexadas",value:String(x.indexed_pages||0)},{label:"Última auditoria",value:x.last_audit_at?new Date(x.last_audit_at).toLocaleString("pt-BR"):"Não executada"}],sections:[{title:"Palavras-chave alvo",content:(x.target_keywords||[]).join(", ")||"Não definidas"},{title:"Pendências",content:(x.issues||[]).map(i=>typeof i==="string"?i:i?.title||JSON.stringify(i)).join("\n")||"Nenhuma pendência registrada."}],responsible:user?.name||"Responsável"}}/></td></tr>)}
    {!loading&&!filtered.length&&<tr><td colSpan={6} className="p-10 text-center text-muted-foreground">Nenhum site cadastrado.</td></tr>}
   </tbody></table></div>
  </section>
  <Modal open={open} onClose={()=>{setOpen(false);setEditing(null)}} title={editing?"Alterar monitoramento SEO":"Novo monitoramento SEO"} onSubmit={save}>
   <Field label="Nome do projeto/site"><input required value={f.form.name} onChange={f.set("name")} className={inputCls}/></Field>
   <Field label="Domínio"><input required value={f.form.domain} onChange={f.set("domain")} placeholder="exemplo.com.br" className={inputCls}/></Field>
   <Field label="Cliente"><select value={f.form.client_id||""} onChange={f.set("client_id")} className={inputCls}><option value="">Sem vínculo</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
   <Field label="Status"><select value={f.form.status} onChange={f.set("status")} className={inputCls}><option value="active">Ativo</option><option value="paused">Pausado</option></select></Field>
   <Field label="Search Console"><input value={f.form.gsc_property||""} onChange={f.set("gsc_property")} placeholder="sc-domain:exemplo.com.br" className={inputCls}/></Field>
   <Field label="GA4"><input value={f.form.ga4_property||""} onChange={f.set("ga4_property")} placeholder="properties/123456" className={inputCls}/></Field>
   <Field label="Score SEO"><input type="number" min="0" max="100" value={f.form.audit_score} onChange={f.set("audit_score")} className={inputCls}/></Field>
   <Field label="Páginas indexadas"><input type="number" min="0" value={f.form.indexed_pages} onChange={f.set("indexed_pages")} className={inputCls}/></Field>
   <Field label="Palavras-chave alvo" span><textarea value={f.form.target_keywords||""} onChange={f.set("target_keywords")} placeholder="seo, google ads, criação de sites" className={inputCls+" min-h-20"}/></Field>
   <Field label="Pendências · uma por linha" span><textarea value={f.form.issues||""} onChange={f.set("issues")} className={inputCls+" min-h-28"}/></Field>
  </Modal>
 </div>;
}