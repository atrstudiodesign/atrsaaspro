import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { ShieldCheck, UserPlus, Users, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const ROLES=[["owner","Proprietário"],["admin","Administrador"],["manager","Gestor"],["sales","Comercial"],["operations","Operacional"],["finance","Financeiro"],["support","Atendimento"],["member","Usuário"]];
const roleLabel=(value)=>ROLES.find(([id])=>id===value)?.[1]||value;

export default function Equipe(){
 const {user}=useAuth();
 const [members,setMembers]=useState([]),[usage,setUsage]=useState({users:0,limit:null}),[loading,setLoading]=useState(true),[working,setWorking]=useState(""),[open,setOpen]=useState(false);
 const [display,setDisplay]=useState("cards");
 const form=useForm({name:"",email:"",password:"",role:"member"});
 const limitText=useMemo(()=>usage.limit?`${usage.users} de ${usage.limit} usuários ativos`:`${usage.users} usuários ativos · sem limite definido`,[usage]);
 const load=async()=>{setLoading(true);try{const {data}=await http.get("/team");setMembers(Array.isArray(data?.members)?data.members:[]);setUsage(data?.usage||{users:0,limit:null});}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível carregar a equipe."));}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const createMember=async(event)=>{event.preventDefault();setWorking("create");try{await http.post("/team",form.form);form.reset();setOpen(false);await load();toast.success("Usuário criado e vinculado à empresa");}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível criar o usuário."));}finally{setWorking("");}};
 const updateRole=async(member,role)=>{setWorking(member.id);try{await http.put(`/team/${member.id}`,{role});await load();toast.success("Papel atualizado");}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível atualizar o papel."));}finally{setWorking("");}};
 const toggleActive=async(member)=>{setWorking(member.id);try{await http.put(`/team/${member.id}`,{is_active:!member.is_active});await load();toast.success(member.is_active?"Acesso desativado":"Acesso reativado");}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível alterar o acesso."));}finally{setWorking("");}};
 if(loading)return <div className="py-20 text-center text-sm text-muted-foreground">Carregando equipe…</div>;
 return <div className="rise space-y-6" data-testid="equipe-page">
  <PageHeader title="Equipe e acessos" subtitle="Gerencie usuários da empresa, papéis e consumo do limite do plano." action={<button type="button" onClick={()=>setOpen(true)} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground sm:w-auto" data-testid="team-add-button"><UserPlus size={15}/>Adicionar usuário</button>}/>
  <ModuleOverview presentation="strip" loading={loading} cards={[["Usuários",countRows(members)],["Limite do plano",usage.limit??null],["Papéis na equipe",members.length?new Set(members.map(x=>x.role).filter(Boolean)).size:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

  <div className="grid gap-4 md:grid-cols-2">
   <div className="rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Users size={18}/></div><div><p className="text-xs uppercase tracking-[.08em] text-muted-foreground">Uso do plano</p><p className="mt-1 text-sm font-semibold">{limitText}</p></div></div></div>
   <div className="rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><ShieldCheck size={18}/></div><div><p className="text-xs uppercase tracking-[.08em] text-muted-foreground">Governança</p><p className="mt-1 text-sm font-semibold">Somente administradores podem alterar a equipe.</p></div></div></div>
  </div>
  <div className="musi-view-toggle" role="group" aria-label="Visualização da equipe">{[["cards","Pessoas"],["table","Acessos e papéis"]].map(([id,label])=><button type="button" key={id} aria-pressed={display===id} onClick={()=>setDisplay(id)}>{label}</button>)}</div>
  {display==="cards"?<section className="musi-card-library" data-testid="musi-team-library">{members.map(member=>{const profile=member.profiles||{};return <article key={member.id} className="musi-panel"><div className="musi-person"><span className="musi-avatar">{String(profile.name||"?").slice(0,2).toUpperCase()}</span><div><h3>{profile.name||"Usuário"}</h3><p>{profile.email||"E-mail não informado"}</p></div></div><dl className="musi-detail-facts"><div><dt>Papel</dt><dd>{roleLabel(member.role)}</dd></div><div><dt>Situação</dt><dd>{member.is_active===true?"Ativo":member.is_active===false?"Inativo":"Não informado"}</dd></div></dl><button type="button" className="musi-caption underline" onClick={()=>setDisplay("table")}>Gerenciar papéis e acessos</button></article>})}{!members.length&&<p className="musi-empty">Nenhum usuário disponível para exibir.</p>}</section>:  <div className="overflow-hidden rounded-xl border border-border bg-card">
   <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-secondary/35 text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Usuário</th><th className="px-4 py-3 font-medium">Papel</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Ação</th></tr></thead><tbody>{members.map(member=>{const profile=member.profiles||{};return <tr key={member.id} className="border-t border-border"><td className="px-4 py-3"><p className="font-semibold">{profile.name||"Usuário"}</p><p className="text-xs text-muted-foreground">{profile.email||"—"}</p></td><td className="px-4 py-3"><select value={member.role} onChange={(e)=>updateRole(member,e.target.value)} disabled={working===member.id||member.role==="owner"} className="rounded-md border border-input bg-background px-3 py-2 text-sm outline-none disabled:opacity-50">{ROLES.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${member.is_active?"bg-primary/10 text-primary":"bg-secondary text-muted-foreground"}`}>{member.is_active?"ATIVO":"INATIVO"}</span></td><td className="px-4 py-3 text-right">{working===member.id?<RefreshCcw size={14} className="ml-auto animate-spin text-primary"/>:<RecordActions testIdPrefix={`team-${member.id}`} title={profile.name||"Usuário"} text={`${profile.email||"Sem e-mail"} · ${roleLabel(member.role)} · ${member.is_active?"ativo":"inativo"}`} onSuspend={member.role!=="owner"&&member.is_active?()=>toggleActive(member):null} onResume={member.role!=="owner"&&!member.is_active?()=>toggleActive(member):null} suspended={!member.is_active} onDelete={member.role!=="owner"?()=>removeMember(member):null} document={{type:"FICHA DE ACESSO",number:String(member.id).slice(0,8).toUpperCase(),title:profile.name||"Usuário",subtitle:"Equipe e acessos",company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"E-mail",value:profile.email||"Não informado"},{label:"Papel",value:roleLabel(member.role)},{label:"Status",value:member.is_active?"Ativo":"Inativo"},{label:"Criado em",value:member.created_at?new Date(member.created_at).toLocaleDateString("pt-BR"):"—"}],notes:"A ficha registra o vínculo do usuário com a empresa ativa.",responsible:user?.name||"Administrador"}}/>}</td></tr>})}{members.length===0&&<tr><td colSpan="4" className="px-4 py-10 text-center text-sm text-muted-foreground">Nenhum usuário interno encontrado.</td></tr>}</tbody></table></div>
  </div>}

  <Modal open={open} onClose={()=>setOpen(false)} title="Adicionar usuário" onSubmit={createMember} submitLabel={working==="create"?"Criando…":"Criar usuário"} testId="team-create-modal">
   <Field label="Nome completo" span><input required value={form.form.name} onChange={form.set("name")} className={inputCls}/></Field>
   <Field label="E-mail"><input required type="email" value={form.form.email} onChange={form.set("email")} className={inputCls}/></Field>
   <Field label="Senha temporária"><input required type="password" minLength={8} autoComplete="new-password" value={form.form.password} onChange={form.set("password")} className={inputCls}/></Field>
   <Field label="Papel" span><select value={form.form.role} onChange={form.set("role")} className={inputCls}>{ROLES.filter(([id])=>id!=="owner").map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field>
   <div className="sm:col-span-2 rounded-md border border-border bg-secondary/30 p-3 text-xs leading-relaxed text-muted-foreground">O novo usuário entra somente na empresa ativa. O backend bloqueia criação ou reativação quando o limite de usuários do plano for atingido.</div>
  </Modal>
 </div>;
}
