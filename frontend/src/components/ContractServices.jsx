import {paymentRowsForLink} from "@/features/contracts-overview/model.mjs";
import {useEffect,useMemo,useState} from "react";
import {toast} from "sonner";
import {http,brlFull,apiError} from "@/lib/api";
const css="rounded-md border border-input bg-background p-2 text-sm";
export default function ContractServices({contracts=[]}){
 const [links,setLinks]=useState([]),[schedules,setSchedules]=useState([]),[finance,setFinance]=useState([]),[saving,setSaving]=useState(false);
 const [form,setForm]=useState({contract_id:"",service_name:"",service_type:"hospedagem",schedule_id:"",domain:""});
 const load=async()=>{try{const r=await Promise.all([http.get("/commercial/contract-services"),http.get("/finance-schedules"),http.get("/finance")]);setLinks(r[0].data||[]);setSchedules(r[1].data||[]);setFinance(r[2].data||[]);}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao consultar vínculos"));}};
 useEffect(()=>{load()},[]);
 const metrics=useMemo(()=>links.map(l=>{const sc=schedules.find(s=>s.id===l.schedule_id);const rows=paymentRowsForLink(finance,l);const open=rows.filter(f=>f.status!=="pago");return {...l,schedule:sc,open:open.length,overdue:open.filter(f=>f.due_date&&f.due_date<new Date().toISOString().slice(0,10)).length,paid:rows.filter(f=>f.status==="pago").length};}),[links,schedules,finance]);
 const save=async e=>{e.preventDefault();setSaving(true);try{await http.post("/commercial/contract-services",{...form,schedule_id:form.schedule_id||null});await load();setForm({...form,service_name:"",schedule_id:"",domain:""});toast.success("Serviço vinculado ao contrato");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao vincular serviço"));}finally{setSaving(false)}};
 const remove=async id=>{try{await http.delete("/commercial/contract-services/"+id);await load();toast.success("Vínculo removido sem excluir cobranças");}catch(e){toast.error(apiError(e.response?.data?.error));}};
 return <section className="space-y-4 rounded-xl border border-border bg-card p-4">
  <div><h2 className="font-semibold">Serviços vinculados aos contratos</h2><p className="text-xs text-muted-foreground">Hospedagem, manutenção, sites, SEO, marketing e assinaturas sincronizados às mensalidades e ao financeiro. Pagamentos Asaas aparecem nos lançamentos vinculados.</p></div>
  <form onSubmit={save} className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
   <label className="text-xs">Contrato<select required className={css+" mt-1 w-full"} value={form.contract_id} onChange={e=>setForm({...form,contract_id:e.target.value,schedule_id:""})}><option value="">Selecionar contrato</option>{contracts.map(c=><option key={c.id} value={c.id}>{c.contract_number} · {c.client_name}</option>)}</select></label>
   <label className="text-xs">Tipo de serviço<select className={css+" mt-1 w-full"} value={form.service_type} onChange={e=>setForm({...form,service_type:e.target.value})}>{["hospedagem","manutencao","site","seo","marketing","sistema","dominio","suporte","outros"].map(x=><option key={x} value={x}>{x.toUpperCase()}</option>)}</select></label>
   <label className="text-xs">Descrição<input required className={css+" mt-1 w-full"} value={form.service_name} onChange={e=>setForm({...form,service_name:e.target.value})}/></label>
   <label className="text-xs">Domínio (opcional)<input className={css+" mt-1 w-full"} value={form.domain} onChange={e=>setForm({...form,domain:e.target.value})}/></label>
   <label className="text-xs">Mensalidade / parcelamento<select className={css+" mt-1 w-full"} value={form.schedule_id} onChange={e=>setForm({...form,schedule_id:e.target.value})}><option value="">Sem cobrança vinculada</option>{schedules.filter(s=>{const c=contracts.find(c=>c.id===form.contract_id);return c&&(c.client_id?s.client_id===c.client_id:(s.client||"").trim().toLowerCase()===(c.client_name||"").trim().toLowerCase());}).map(s=><option key={s.id} value={s.id}>{s.description} · {brlFull(s.amount)}</option>)}</select></label>
   <button disabled={saving||!contracts.length} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground self-end">Vincular serviço</button>
  </form>
  <div className="space-y-2">{metrics.map(l=><div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"><div><p className="text-sm font-semibold">{l.service_name} · {l.service_type}</p><p className="text-xs text-muted-foreground">{contracts.find(c=>c.id===l.contract_id)?.contract_number||"Contrato"} · {l.domain||"Sem domínio"} · {l.schedule?brlFull(l.schedule.amount):"Sem cobrança"} · {l.paid} pagos · {l.open} em aberto · {l.overdue} vencidos</p></div><button className={css} onClick={()=>remove(l.id)}>Desvincular</button></div>)}{!metrics.length&&<p className="text-xs text-muted-foreground">Nenhum serviço vinculado.</p>}</div>
 </section>;
}