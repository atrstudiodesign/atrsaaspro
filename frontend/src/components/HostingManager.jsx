import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { http, brlFull, apiError } from "@/lib/api";

const empty = {client_name:"",domain:"",provider:"vercel",monthly_amount:"",due_day:"13",notes:""};
const cls = "rounded-md border border-input bg-background px-3 py-2 text-sm";
export default function HostingManager({ onFinanceChange }) {
 const {user}=useAuth();
 const canControlVercel=user?.is_super_admin===true&&String(user?.email||"").trim().toLowerCase()==="tramposshop@gmail.com";
 const [rows,setRows]=useState([]),[finance,setFinance]=useState([]),[form,setForm]=useState(empty);
 const [adding,setAdding]=useState(false),[editingId,setEditingId]=useState(null),[working,setWorking]=useState("");
 const [vercelProjects,setVercelProjects]=useState([]),[vercelError,setVercelError]=useState("");
 const [paymentIds,setPaymentIds]=useState({});
 const refresh=async()=>{try{const [a,b]=await Promise.all([http.get("/hosting"),http.get("/finance")]);setRows(Array.isArray(a.data)?a.data:[]);setFinance(Array.isArray(b.data)?b.data:[]);try{const v=await http.get("/vercel-inventory");setVercelProjects(Array.isArray(v.data)?v.data:[]);setVercelError("")}catch(err){setVercelError(apiError(err.response?.data?.error,"Falha ao consultar o inventário Vercel"))}}catch(e){toast.error(apiError(e.response?.data?.error,"Erro ao carregar hospedagens"));}};
 useEffect(()=>{refresh();},[]);
 const register=async e=>{e.preventDefault();setWorking("new");try{
  const amount=Number(form.monthly_amount),day=Number(form.due_day);
  if(!amount||day<1||day>28)throw new Error("Informe valor e vencimento válidos.");
  const payload={...form,monthly_amount:amount,due_day:day};
  if(editingId) await http.put("/hosting/"+editingId,payload); else await http.post("/hosting",payload);
  setAdding(false);setEditingId(null);setForm(empty);await refresh();toast.success(editingId?"Hospedagem atualizada":"Hospedagem cadastrada. Ative a mensalidade na ação correspondente.");
 }catch(e){toast.error(apiError(e.response?.data?.error,e.message||"Falha ao cadastrar"));}finally{setWorking("");}};
 const activate=async row=>{setWorking(row.id);try{
  const now=new Date();const y=now.getFullYear(),m=now.getMonth();const day=Math.min(row.due_day,28);
  let first=new Date(y,m,day);if(first<new Date(y,m,now.getDate()))first=new Date(y,m+1,day);
  const iso=[first.getFullYear(),String(first.getMonth()+1).padStart(2,"0"),String(first.getDate()).padStart(2,"0")].join("-");
  const {data:s}=await http.post("/finance-schedules",{description:"HOSPEDAGEM "+row.domain,client:row.client_name,kind:"receber",amount:Number(row.monthly_amount),category:"HOSPEDAGEM",first_due_date:iso,installment_count:null});
  await http.put("/hosting/"+row.id,{schedule_id:s.id});
  await refresh();onFinanceChange?.();toast.success("Mensalidade ativada");
 }catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao ativar mensalidade. Verifique cobranças antes de tentar novamente."));}finally{setWorking("");}};
 const classifyProject=async(p,status)=>{setWorking(p.id);try{await http.put("/vercel-inventory/"+p.id,{assignment_status:status,client_id:p.client_id||null});const {data}=await http.get("/vercel-inventory");setVercelProjects(Array.isArray(data)?data:[]);toast.success("Classificação do projeto atualizada")}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível classificar este projeto"))}finally{setWorking("")}};
 const controlProject=async(p,action)=>{if(!window.confirm(`${action==="pause"?"Suspender":"Reativar"} o projeto ${p.project_name}?`))return;setWorking(p.id);try{await http.post(`/vercel-inventory/${p.id}/${action}`,{action,confirm_project_name:p.project_name});toast.success("Operação confirmada pela Vercel");await refresh();}catch(e){toast.error(apiError(e.response?.data?.error,"Operação não confirmada pela Vercel"));}finally{setWorking("");}};
 const patch=async(row,status)=>{setWorking(row.id);try{await http.put("/hosting/"+row.id,{status});await refresh();toast.success("Hospedagem atualizada");}catch(e){toast.error(apiError(e.response?.data?.error))}finally{setWorking("");}};
 const link=async(f,paymentId)=>{setWorking(f.id);try{await http.post("/billing/hosting/link-payment",{finance_id:f.id,asaas_payment_id:paymentId});await refresh();onFinanceChange?.();toast.success("Vínculo identificado e status do Asaas consultado");}catch(e){toast.error(apiError(e.response?.data?.error))}finally{setWorking("");}};
 const sync=async(f)=>{setWorking(f.id);try{await http.post("/billing/hosting/sync-payment",{finance_id:f.id});await refresh();onFinanceChange?.();toast.success("Status da cobrança consultado; crédito exige comprovação");}catch(e){toast.error(apiError(e.response?.data?.error))}finally{setWorking("");}};
 const reconcileLinked=async()=>{const linked=finance.filter(f=>f.kind==="receber"&&f.asaas_payment_id&&rows.some(h=>h.schedule_id&&h.schedule_id===f.schedule_id));if(!linked.length){toast.info("Nenhuma cobrança Asaas de hospedagem vinculada para conferir.");return;}setWorking("reconcile-all");let ok=0,failed=0;for(const item of linked){try{await http.post("/billing/hosting/sync-payment",{finance_id:item.id});ok++}catch(_){failed++}}await refresh();onFinanceChange?.();setWorking("");if(ok)toast.success(`${ok} cobrança(s) consultada(s) no Asaas`);if(failed)toast.error(`${failed} cobrança(s) exigem conferência manual`);};

 return <section className="rounded-xl border border-border bg-card p-4 space-y-4" data-testid="hosting-manager">
  <div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="font-display text-lg font-semibold">Hospedagens de clientes</h2><p className="text-xs text-muted-foreground">Mensalidades vinculadas ao financeiro e boletos Asaas. Sem suspensão automática de sites.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!!working} onClick={reconcileLinked} className={cls+" font-semibold"}>{working==="reconcile-all"?"Conferindo Asaas...":"Conferir cobranças Asaas"}</button><button onClick={()=>{setAdding(!adding);if(adding){setEditingId(null);setForm(empty)}}} className={cls+" font-semibold"}>{adding?"Fechar":"+ Cadastrar hospedagem"}</button></div></div>
  {adding&&<form onSubmit={register} className="grid gap-3 md:grid-cols-3 rounded-lg bg-secondary/20 p-3">
   <label className="text-xs">Cliente<input required className={cls+" mt-1 w-full"} value={form.client_name} onChange={e=>setForm({...form,client_name:e.target.value})}/></label>
   <label className="text-xs">Domínio<input required placeholder="exemplo.com.br" className={cls+" mt-1 w-full"} value={form.domain} onChange={e=>setForm({...form,domain:e.target.value.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/$/,"")})}/></label>
   <label className="text-xs">Plataforma<select className={cls+" mt-1 w-full"} value={form.provider} onChange={e=>setForm({...form,provider:e.target.value})}><option value="vercel">Vercel</option><option value="cloudflare">Cloudflare</option><option value="outros">Outros</option></select></label>
   <label className="text-xs">Mensalidade (R$)<input required type="number" min="0.01" step="0.01" className={cls+" mt-1 w-full"} value={form.monthly_amount} onChange={e=>setForm({...form,monthly_amount:e.target.value})}/></label>
   <label className="text-xs">Vencimento (dia 1 a 28)<input required type="number" min="1" max="28" className={cls+" mt-1 w-full"} value={form.due_day} onChange={e=>setForm({...form,due_day:e.target.value})}/></label>
   <label className="text-xs">Observações<input className={cls+" mt-1 w-full"} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
   <button disabled={working==="new"} type="submit" className="rounded-md bg-primary px-4 py-2 font-semibold text-sm text-primary-foreground md:col-span-3">{editingId?"Salvar alterações":"Cadastrar hospedagem"}</button>
  </form>}
  <details open className="rounded-lg border border-primary/30 p-3"><summary className="cursor-pointer text-sm font-semibold">Inventário Vercel ({vercelProjects.length} projetos) — classificar projetos</summary><p className="my-2 text-xs text-muted-foreground">Projetos importados sem cliente ou cobrança automática. Suspensão bloqueada até validação individual.</p>{vercelError&&<p role="alert" className="text-xs text-destructive">{vercelError}</p>}<div className="max-h-72 overflow-y-auto divide-y divide-border">{vercelProjects.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><p className="text-sm font-medium">{p.project_name}</p><p className="text-[11px] text-muted-foreground">{p.vercel_project_id}</p></div>{p.client_id?<span className="rounded border border-border px-2 py-1 text-xs">Vinculado ao cliente</span>:<select aria-label={"Classificação "+p.project_name} className={cls+" text-xs"} value={p.assignment_status||"unassigned"} disabled={!!working} onChange={e=>classifyProject(p,e.target.value)}><option value="unassigned">Sem classificação</option><option value="internal">Interno — ATR Studio</option><option value="shared">Compartilhado</option></select>}{canControlVercel&&p.client_id&&p.assignment_status==="client_exclusive"&&p.suspension_allowed===true&&<div className="flex gap-2"><button type="button" disabled={!!working} className={cls} onClick={()=>controlProject(p,"pause")}>Suspender</button><button type="button" disabled={!!working} className={cls} onClick={()=>controlProject(p,"resume")}>Reativar</button></div>}</div>)}</div></details>
  <div className="space-y-3">{rows.length===0?<p className="text-sm text-muted-foreground">Nenhuma hospedagem cadastrada. Os sites existentes não serão adicionados automaticamente.</p>:rows.map(row=>{
   const related=finance.filter(f=>Boolean(row.schedule_id)&&f.schedule_id===row.schedule_id&&f.tenant_id===row.tenant_id&&f.kind==="receber").sort((a,b)=>String(b.due_date).localeCompare(String(a.due_date)));
   const open=related.filter(f=>f.status!=="pago");
   return <div key={row.id} className="rounded-lg border border-border p-3 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-sm">{row.client_name} · {row.domain}</p><p className="text-xs text-muted-foreground">{row.provider} · {brlFull(row.monthly_amount)} por mês · dia {row.due_day} · {open.length} em aberto</p></div>
     <div className="flex flex-wrap items-center gap-2">{!row.schedule_id&&<button disabled={!!working} onClick={()=>activate(row)} className={cls}>Ativar mensalidade</button>}
      <button type="button" disabled={!!working} onClick={()=>editHosting(row)} className={cls}>Alterar</button>
      <button type="button" disabled={!!working||Boolean(row.schedule_id)} onClick={()=>removeHosting(row)} className={cls+" text-destructive"} title={row.schedule_id?"Remova a cobrança recorrente antes de excluir":""}>Excluir</button>
      <select aria-label={"Status "+row.domain} value={row.status} disabled={!!working} onChange={e=>patch(row,e.target.value)} className={cls}><option value="ativo">Ativo</option><option value="aviso">Aviso enviado</option><option value="inadimplente">Inadimplente</option><option value="encerrado">Encerrado</option></select>
     </div></div>
    {related.slice(0,4).map(f=><div key={f.id} className="grid gap-2 items-center border-t border-border/70 pt-2 md:grid-cols-[1fr_auto_auto]">
     <div><p className="text-xs font-medium">{f.description} · {f.due_date} · {brlFull(f.amount)}</p><p className="text-xs text-muted-foreground">{f.status} · Asaas: {f.asaas_status||"Não vinculado"}</p></div>
     {!row.client_id||!f.client_id||row.client_id!==f.client_id?<p className="text-xs text-amber-600">Cliente do lançamento ainda não comprovado; conciliação bloqueada.</p>:f.asaas_payment_id?<div className="flex items-center gap-2"><button disabled={!!working} className={cls} onClick={()=>sync(f)}>Sincronizar Asaas</button>{f.asaas_invoice_url&&<a className="text-xs underline" href={f.asaas_invoice_url} target="_blank" rel="noreferrer">Abrir boleto</a>}</div>:<div className="space-y-1"><div className="flex gap-2"><input aria-label="ID do boleto Asaas" placeholder="ID Asaas pay_..." className={cls+" w-44"} value={paymentIds[f.id]||""} onChange={e=>setPaymentIds({...paymentIds,[f.id]:e.target.value})}/><button disabled={!!working||!paymentIds[f.id]} className={cls} onClick={()=>link(f,paymentIds[f.id])}>Vincular</button></div><p className="text-xs break-all text-muted-foreground">Referência externa esperada: atrfinance|{f.tenant_id}|{f.id}</p></div>}
     <span className="text-xs">{f.status==="pago"?"Pago":f.status==="atrasado"?"Atrasado":"Pendente"}</span>
    </div>)}
   </div>;
  })}</div>
 </section>;
}
