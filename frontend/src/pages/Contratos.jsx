import { contractCounts, groupContracts } from "@/features/contracts-overview/model.mjs";
import "@/features/contracts-overview/contracts.css";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import ContractServices from "@/components/ContractServices";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive, CheckCircle2, FileSignature,
  Plus, RefreshCw, RotateCcw, Search, ShieldCheck, SlidersHorizontal, Truck, X
} from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, inputCls, PageHeader } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser, formatDocumentMoney } from "@/lib/documents";

const fmtDate=(value)=>value?new Date(String(value).slice(0,10)+"T12:00:00").toLocaleDateString("pt-BR"):"—";
const todayIso=()=>new Date().toISOString().slice(0,10);
const daysBetween=(date)=>{
  if(!date)return null;
  const start=new Date(todayIso()+"T12:00:00"),end=new Date(String(date).slice(0,10)+"T12:00:00");
  return Math.ceil((end-start)/86400000);
};
const statusLabel={
  draft:"Rascunho",signed:"Assinado",active:"Ativo",expired:"Encerrado",cancelled:"Cancelado",
  legacy:"Aguardando contrato",rental:"Locação"
};
const renewalLabel={none:"Sem renovação",manual:"Renovação manual",automatic:"Renovação automática"};
const lifecycleInitial={
  status:"draft",effective_start:"",effective_end:"",renewal_mode:"manual",renewal_notice_days:30,
  owner_name:"",next_action_at:"",next_action_note:""
};

function badgeClass(status){
  if(status==="active"||status==="signed")return "border-primary/35 bg-primary/10 text-primary";
  if(status==="expired"||status==="cancelled")return "border-destructive/30 bg-destructive/10 text-destructive";
  if(status==="legacy")return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  return "border-border bg-secondary/30 text-muted-foreground";
}

export default function Contratos(){
  const {user}=useAuth();
  const [contracts,setContracts]=useState([]),[proposals,setProposals]=useState([]),[rentals,setRentals]=useState([]),[archived,setArchived]=useState([]);
  const [clientOptions,setClientOptions]=useState([]),[serviceOptions,setServiceOptions]=useState([]),[templateOptions,setTemplateOptions]=useState([]),[preparing,setPreparing]=useState(false),[prepareBusy,setPrepareBusy]=useState(false);
  const [futureDraft,setFutureDraft]=useState({client_id:"",template_id:"",title:"",scope:"",payment_terms:"",terms:"",valid_until:"",items:[]});
  const loadFutureOptions=async()=>{try{const [c,s,t]=await Promise.all([http.get("/clients"),http.get("/services"),http.get("/commercial/templates")]);setClientOptions(Array.isArray(c.data)?c.data:[]);setServiceOptions(Array.isArray(s.data)?s.data:[]);setTemplateOptions(Array.isArray(t.data)?t.data:[])}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível carregar clientes e serviços"))}};
  const addFutureService=(serviceId)=>{const item=serviceOptions.find(x=>x.id===serviceId);if(!item)return;setFutureDraft(v=>({...v,items:[...v.items,{service_id:item.id,description:item.name||item.title||"Serviço",quantity:1,unit_price:Number(item.base_price||item.price||0)}]}))};
  const createFutureDraft=async(e)=>{e.preventDefault();const cl=clientOptions.find(c=>c.id===futureDraft.client_id);if(!cl||!futureDraft.items.length||!futureDraft.title.trim())return toast.error("Selecione cliente, serviço e título.");if(futureDraft.items.some(item=>!String(item.description||"").trim()||!Number.isFinite(Number(item.quantity))||Number(item.quantity)<=0||!Number.isFinite(Number(item.unit_price))||Number(item.unit_price)<0))return toast.error("Revise os serviços: descrição obrigatória, quantidade positiva e valor não negativo.");setPrepareBusy(true);try{const {data}=await http.post("/commercial/proposals",{title:futureDraft.title,client_id:cl.id,client_name:cl.name||cl.company,template_id:futureDraft.template_id||null,scope:futureDraft.scope,terms:futureDraft.terms,payment_terms:futureDraft.payment_terms,valid_until:futureDraft.valid_until||null,items:futureDraft.items.map((i,index)=>({...i,sort_order:index})),internal_notes:"Minuta futura preparada em Contratos; sujeita a revisão e aprovação."});await fetchAll();setPreparing(false);setFutureDraft({client_id:"",template_id:"",title:"",scope:"",payment_terms:"",terms:"",valid_until:"",items:[]});toast.success(`Minuta comercial #${data?.proposal?.number||""} criada como rascunho. Revise em Propostas antes da aprovação e geração do contrato.`)}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível preparar a minuta"))}finally{setPrepareBusy(false)}};

  const [query,setQuery]=useState(""),[statusFilter,setStatusFilter]=useState("all"),[renewalFilter,setRenewalFilter]=useState("all"),[showArchived,setShowArchived]=useState(false);
  const [sources,setSources]=useState({}),[servicesOpen,setServicesOpen]=useState(false);
  const [syncing,setSyncing]=useState(false),[loading,setLoading]=useState(true),[editing,setEditing]=useState(null),[lifecycle,setLifecycle]=useState(lifecycleInitial),[saving,setSaving]=useState(false);

  const fetchAll=useCallback(async()=>{
    const [c,p,r,a]=await Promise.allSettled([
      http.get("/commercial/contracts"),
      http.get("/commercial/proposals"),
      http.get("/rentals"),
      http.get("/commercial/contracts/archived")
    ]);
    setContracts(c.status==="fulfilled"&&Array.isArray(c.value.data)?c.value.data:[]);
    setProposals(p.status==="fulfilled"&&Array.isArray(p.value.data)?p.value.data:[]);
    setRentals(r.status==="fulfilled"&&Array.isArray(r.value.data)?r.value.data:[]);
    setArchived(a.status==="fulfilled"&&Array.isArray(a.value.data)?a.value.data:[]);
    const valid=x=>x.status==="fulfilled"&&Array.isArray(x.value.data);
    setSources({contracts:valid(c),proposals:valid(p),rentals:valid(r),archived:valid(a)});
  },[]);

  const syncContracts=useCallback(async({silent=false}={})=>{
    setSyncing(true);
    try{
      const {data}=await http.post("/commercial/contracts/sync");
      await fetchAll();
      const created=Array.isArray(data?.created)?data.created.length:0;
      const failed=Array.isArray(data?.failed)?data.failed.length:0;
      if(!silent){
        if(created)toast.success(`${created} contrato(s) sincronizado(s) a partir de propostas aprovadas`);
        else toast.success("Contratos já estão sincronizados");
        if(failed)toast.error(`${failed} contrato(s) não puderam ser sincronizados`);
      }
    }catch(err){
      if(!silent)toast.error(apiError(err.response?.data?.error,"Não foi possível sincronizar contratos."));
      await fetchAll();
    }finally{setSyncing(false)}
  },[fetchAll]);

  useEffect(()=>{
    let active=true;
    (async()=>{
      setLoading(true);
      try{await fetchAll()}finally{if(active)setLoading(false)}
    })();
    return()=>{active=false};
  },[fetchAll]);

  const contractProposalIds=useMemo(()=>new Set([...contracts,...archived].map(x=>x.proposal_id).filter(Boolean)),[contracts,archived]);
  const proposalById=useMemo(()=>new Map(proposals.map(p=>[p.id,p])),[proposals]);
  const pendingProposals=useMemo(()=>sources.contracts&&sources.archived?proposals.filter(p=>
    (p.signed_at||["approved","signed"].includes(String(p.status||"").toLowerCase()))&&!contractProposalIds.has(p.id)
  ):[],[proposals,contractProposalIds,sources.contracts,sources.archived]);

  const normalized=useMemo(()=>{
    const persisted=contracts.map(x=>{
      const proposal=proposalById.get(x.proposal_id);
      const end=x.effective_end||x.valid_until||null;
      const remaining=daysBetween(end);
      const visualStatus=(remaining!==null&&remaining<0&&!["cancelled","expired"].includes(String(x.status||"").toLowerCase()))?"expired":String(x.status||"draft").toLowerCase();
      return {...x,rowType:"commercial_contract",displayId:x.contract_number,type:x.contract_type||"Contrato de prestação de serviços",name:x.title,client:x.client_name,value:x.total==null?null:Number(x.total),date:end,remaining,visualStatus,proposal_number:proposal?.number||null,icon:FileSignature};
    });
    const legacy=pendingProposals.map(x=>({...x,rowType:"legacy_proposal",displayId:`PROP-${x.number||String(x.id).slice(0,8)}`,type:"Proposta aprovada/assinada",name:x.title,client:x.client_name,value:x.total==null?null:Number(x.total),date:x.valid_until,remaining:daysBetween(x.valid_until),visualStatus:"legacy",icon:FileSignature}));
    const rentalRows=rentals.map(x=>({...x,rowType:"rental",displayId:x.contract_number||String(x.id).slice(0,8).toUpperCase(),type:"Contrato de locação",name:x.equipment_name||x.contract_number||"Locação",client:x.client||"Cliente",value:(x.total??x.amount)==null?null:Number(x.total??x.amount),date:x.end_date||x.return_due_date,remaining:daysBetween(x.end_date||x.return_due_date),visualStatus:"rental",icon:Truck}));
    return [...persisted,...legacy,...rentalRows];
  },[contracts,pendingProposals,rentals,proposalById]);

  const archivedRows=useMemo(()=>archived.map(x=>({...x,rowType:"commercial_contract",displayId:x.contract_number,type:x.contract_type||"Contrato de prestação de serviços",name:x.title,client:x.client_name,value:x.total==null?null:Number(x.total),date:x.effective_end||x.valid_until,remaining:daysBetween(x.effective_end||x.valid_until),visualStatus:String(x.status||"draft").toLowerCase(),icon:FileSignature})),[archived]);

  const source=showArchived?archivedRows:normalized;
  const filtered=useMemo(()=>{
    const q=query.trim().toLowerCase();
    return source.filter(x=>{
      const text=`${x.displayId||""} ${x.name||""} ${x.client||""} ${x.type||""} ${x.owner_name||""} ${x.next_action_note||""}`.toLowerCase();
      if(q&&!text.includes(q))return false;
      if(statusFilter!=="all"&&x.visualStatus!==statusFilter)return false;
      if(renewalFilter!=="all"){
        if(x.rowType!=="commercial_contract")return false;
        if(String(x.renewal_mode||"manual")!==renewalFilter)return false;
      }
      return true;
    });
  },[source,query,statusFilter,renewalFilter]);

  const actual=normalized.filter(x=>x.rowType==="commercial_contract");
  const summary=contractCounts(actual);
  const upcoming=[...summary.ending].sort((a,b)=>a.remaining-b.remaining).slice(0,4);
  const groups=groupContracts(filtered);
  const partial=!loading&&!showArchived&&(!sources.contracts||!sources.proposals||!sources.archived);
  const contractCurrency=c=>{const value=c.rowType==="legacy_proposal"?c.currency:c.source_snapshot?.proposal?.currency;return ["BRL","EUR","USD"].includes(value)?value:"BRL";};
  const showValue=(value,currency="BRL")=>Number.isFinite(value)?formatDocumentMoney(value,currency):"Não informado";
  const activeAmounts=[...new Set(summary.active.map(contractCurrency))].map(currency=>showValue(summary.active.filter(c=>contractCurrency(c)===currency).reduce((sum,c)=>sum+c.value,0),currency)).join(" · ");
  const refresh=async()=>{setLoading(true);try{await fetchAll();}finally{setLoading(false);}};
  const viewContracts=(archive)=>{setShowArchived(archive);setQuery("");setStatusFilter("all");setRenewalFilter("all");};

  const createVersion=async(contract)=>{
    try{await http.post(`/commercial/contracts/from-proposal/${contract.proposal_id}`);await fetchAll();toast.success("Nova versão do contrato criada")}
    catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível criar nova versão."))}
  };
  const syncOne=async(proposal)=>{
    try{await http.post(`/commercial/contracts/from-proposal/${proposal.id}`);await fetchAll();toast.success("Contrato gerado a partir da proposta")}
    catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível gerar o contrato."))}
  };
  const archiveContract=async(contract)=>{
    if(!window.confirm(`Retirar ${contract.contract_number} da lista ativa? O contrato será arquivado e poderá ser restaurado. A assinatura e o histórico serão preservados.`))return;
    try{await http.post(`/commercial/contracts/${contract.id}/archive`);await fetchAll();toast.success("Contrato arquivado")}
    catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível arquivar o contrato."))}
  };
  const restoreContract=async(contract)=>{
    try{await http.post(`/commercial/contracts/${contract.id}/restore`);await fetchAll();toast.success("Contrato restaurado")}
    catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível restaurar o contrato."))}
  };
  const deleteContract=async(contract)=>{
    if(!window.confirm(`Excluir definitivamente o rascunho ${contract.contract_number}?`))return;
    try{await http.delete(`/commercial/contracts/${contract.id}`);await fetchAll();toast.success("Rascunho de contrato excluído")}
    catch(err){toast.error(apiError(err.response?.data?.error,"Contrato com histórico deve ser arquivado, não excluído."))}
  };

  const openLifecycle=(contract)=>{
    setEditing(contract);
    setLifecycle({
      status:contract.status||"draft",
      effective_start:contract.effective_start||contract.start_forecast||"",
      effective_end:contract.effective_end||contract.valid_until||"",
      renewal_mode:contract.renewal_mode||"manual",
      renewal_notice_days:Number(contract.renewal_notice_days??30),
      owner_name:contract.owner_name||"",
      next_action_at:contract.next_action_at||"",
      next_action_note:contract.next_action_note||""
    });
  };

  const saveLifecycle=async(e)=>{
    e.preventDefault();if(!editing)return;
    setSaving(true);
    try{
      await http.put(`/commercial/contracts/${editing.id}`,lifecycle);
      setEditing(null);await fetchAll();toast.success("Gestão do contrato atualizada");
    }catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível atualizar o contrato."))}
    finally{setSaving(false)}
  };

  const documentFor=(contract)=>{
    const rows=Array.isArray(contract.items)?contract.items.map(item=>({description:item.description,quantity:item.quantity,unit:item.unit_price,total:item.total??Number(item.quantity||0)*Number(item.unit_price||0)})):[];
    return {
      type:contract.contract_type||"CONTRATO DE PRESTAÇÃO DE SERVIÇOS",number:contract.contract_number,title:contract.title,
      subtitle:`Versão ${contract.version||1} · documento versionado`,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),
      recipient:[
        {label:"Cliente",value:contract.client_name},{label:"Contrato",value:contract.contract_number},{label:"Versão",value:contract.version||1},
        {label:"Vigência",value:`${fmtDate(contract.effective_start||contract.start_forecast)} até ${fmtDate(contract.effective_end||contract.valid_until)}`},
        {label:"Renovação",value:renewalLabel[contract.renewal_mode||"manual"]},{label:"Pagamento",value:contract.payment_terms||contract.payment_method||"A combinar"},
        {label:"Status",value:statusLabel[contract.status]||contract.status}
      ],
      rows,total:contract.total,currency:contractCurrency(contract),
      sections:[
        {title:"1. Objeto e escopo",content:contract.scope||"Escopo conforme itens deste contrato."},
        {title:"2. Condições específicas",content:contract.contract_terms||"Condições conforme proposta aprovada."},
        {title:"3. Pagamento",content:[contract.payment_terms||contract.payment_method||"A combinar",contract.source_snapshot?.proposal?.installments?`Parcelamento comercial: ${contract.source_snapshot.proposal.installments}x sem juros`:""].filter(Boolean).join("\n")},
        {title:"4. Vigência, prazo e garantia",content:`Vigência: ${fmtDate(contract.effective_start||contract.start_forecast)} a ${fmtDate(contract.effective_end||contract.valid_until)}. Prazo operacional: ${contract.delivery_days?`${contract.delivery_days} dias úteis`:"a combinar"}. Garantia: ${contract.warranty_days?`${contract.warranty_days} dias`:"conforme escopo"}.`},
        {title:"5. Renovação",content:`${renewalLabel[contract.renewal_mode||"manual"]}. Aviso operacional: ${contract.renewal_notice_days??30} dias antes do término.`},
        {title:"6. Aceite",content:contract.acceptance_terms||"O aceite confirma ciência e concordância com este instrumento."},
        {title:"7. Observações",content:contract.notes||"Sem observações adicionais."}
      ],
      notes:`Snapshot preservado da proposta original. Criado em ${contract.created_at?new Date(contract.created_at).toLocaleString("pt-BR"):"data não informada"}.`,
      responsible:user?.name||"Responsável ATR Studio",
      signature:contract.signature_data?{signer_name:contract.signer_name,signer_tax_id:contract.signer_tax_id,signature_data:contract.signature_data,image:contract.signature_data,signed_at:contract.signed_at}:null,
      initialMode:"contract"
    };
  };

  return <div className="rise space-y-6">
    <PageHeader
      title="Contratos & renovações"
      subtitle="Gestão de vigência, assinatura, renovação, valores, responsáveis e histórico sincronizado com propostas."
      action={<div className="flex flex-wrap gap-2">
        <button type="button" onClick={()=>syncContracts()} disabled={syncing} className="inline-flex h-10 items-center gap-2 rounded-md border border-primary/30 px-4 text-sm font-semibold text-primary disabled:opacity-50"><RefreshCw size={15} className={syncing?"animate-spin":""}/> {syncing?"Sincronizando...":"Sincronizar"}</button>
        <button type="button" onClick={()=>viewContracts(!showArchived)} className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold">{showArchived?<RotateCcw size={15}/>:<Archive size={15}/>} {showArchived?"Ver ativos":sources.archived?`Arquivados (${archived.length})`:"Arquivados"}</button>
      </div>}
    />
    <ModuleOverview title="Carteira de contratos" loading={loading} actionLabel="Ver carteira por cliente"
      description="Indicadores de contratos registrados. Propostas aguardando geração e locações não entram nos valores em vigor."
      cards={[["Contratos em vigor",sources.contracts?summary.active.length:null],["Vencem em até 30 dias",sources.contracts?summary.ending.length:null],["Valor em vigor",sources.contracts&&summary.active.every(x=>Number.isFinite(x.value))?activeAmounts||"—":null],["Propostas aguardando contrato",sources.contracts&&sources.proposals&&sources.archived?pendingProposals.length:null]]}>
      <div className="atr-contract-charts">
        <section className="atr-ops-box atr-contract-chart" aria-label="Contratos por situação"><h3>Contratos por situação</h3><small>Apenas documentos efetivamente gerados.</small>
          {loading?<p>Carregando…</p>:!sources.contracts?<p>Não foi possível confirmar os contratos.</p>:!actual.length?<p>Nenhum contrato ativo nesta carteira.</p>:<ul>{summary.status.map(([label,n])=><li key={label}><div><span>{statusLabel[label]||"Não informado"}</span><strong>{n}</strong></div><div className="atr-contract-track" aria-hidden="true"><span style={{width:(n/actual.length*100)+"%"}}/></div></li>)}</ul>}
        </section>
        <section className="atr-ops-box atr-contract-queue" aria-label="Renovações próximas"><h3>Vencimentos próximos</h3><small>Contratos em vigor com fim nos próximos 30 dias.</small>
          {loading?<p>Carregando…</p>:!sources.contracts?<p>Dados não confirmados.</p>:!upcoming.length?<p>Nenhum vencimento neste intervalo.</p>:<ul>{upcoming.map(x=><li key={x.id}><span>{x.client||x.displayId}</span><time dateTime={String(x.date).slice(0,10)}>{fmtDate(x.date)}</time></li>)}</ul>}
        </section>
      </div>
    </ModuleOverview>
    {(partial||(!loading&&showArchived&&!sources.archived))&&<div role="status" className="rounded-lg border border-amber-500/30 p-3 text-sm"><p>Algumas fontes não responderam. Dados indisponíveis não são tratados como zero.</p><button type="button" onClick={refresh} className="mt-2 text-primary underline">Tentar novamente</button></div>}

    <section className="rounded-xl border border-primary/30 bg-card p-4 space-y-3" data-testid="future-contract-preparation"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Preparar contrato para cliente cadastrado</h2><p className="text-xs text-muted-foreground">Selecione cliente ativo no cadastro, modelo e serviços. A minuta nasce em rascunho; só se transforma em contrato após aprovação, sem cobrar automaticamente.</p></div><button type="button" className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={()=>{setPreparing(v=>!v);loadFutureOptions()}}>{preparing?"Fechar":"Preparar contrato"}</button></div>{preparing&&<form onSubmit={createFutureDraft} className="grid gap-3 md:grid-cols-2"><Field label="Cliente cadastrado"><select required className={inputCls} value={futureDraft.client_id} onChange={e=>setFutureDraft(v=>({...v,client_id:e.target.value}))}><option value="">Selecionar cliente</option>{clientOptions.filter(c=>!["inactive","inativo","archived"].includes(String(c.status||"").toLowerCase())).map(c=><option key={c.id} value={c.id}>{c.name||c.company}</option>)}</select></Field><Field label="Modelo de serviço"><select className={inputCls} value={futureDraft.template_id} onChange={e=>{const t=templateOptions.find(x=>x.id===e.target.value);setFutureDraft(v=>({...v,template_id:e.target.value,title:t?.name||v.title,scope:t?.description||v.scope,terms:t?.default_terms||v.terms,payment_terms:t?.default_payment_terms||v.payment_terms}))}}><option value="">Sem modelo</option>{templateOptions.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><Field label="Título da minuta"><input required className={inputCls} value={futureDraft.title} onChange={e=>setFutureDraft(v=>({...v,title:e.target.value}))}/></Field><Field label="Adicionar serviço cadastrado"><select className={inputCls} value="" onChange={e=>addFutureService(e.target.value)}><option value="">Selecionar serviço para incluir</option>{serviceOptions.map(x=><option key={x.id} value={x.id}>{x.name||x.title}</option>)}</select></Field><div className="md:col-span-2 space-y-2">{futureDraft.items.map((item,index)=><div key={index} className="grid grid-cols-[1fr_80px_120px_auto] items-center gap-2"><input className={inputCls} aria-label="Descrição do serviço" value={item.description} onChange={e=>setFutureDraft(v=>({...v,items:v.items.map((x,i)=>i===index?{...x,description:e.target.value}:x)}))}/><input className={inputCls} type="number" min="1" aria-label="Quantidade" value={item.quantity} onChange={e=>setFutureDraft(v=>({...v,items:v.items.map((x,i)=>i===index?{...x,quantity:Number(e.target.value)}:x)}))}/><input className={inputCls} type="number" min="0" step=".01" aria-label="Valor unitário" value={item.unit_price} onChange={e=>setFutureDraft(v=>({...v,items:v.items.map((x,i)=>i===index?{...x,unit_price:Number(e.target.value)}:x)}))}/><button type="button" className="text-sm text-destructive" onClick={()=>setFutureDraft(v=>({...v,items:v.items.filter((_,i)=>i!==index)}))}>Excluir</button></div>)}</div><div className="md:col-span-2"><Field label="Escopo previsto"><textarea className={inputCls} rows={3} value={futureDraft.scope} onChange={e=>setFutureDraft(v=>({...v,scope:e.target.value}))}/></Field></div><Field label="Condições de pagamento"><input className={inputCls} value={futureDraft.payment_terms} onChange={e=>setFutureDraft(v=>({...v,payment_terms:e.target.value}))}/></Field><Field label="Validade da minuta"><input type="date" className={inputCls} value={futureDraft.valid_until} onChange={e=>setFutureDraft(v=>({...v,valid_until:e.target.value}))}/></Field><div className="md:col-span-2"><Field label="Cláusulas iniciais para revisão"><textarea className={inputCls} rows={4} value={futureDraft.terms} onChange={e=>setFutureDraft(v=>({...v,terms:e.target.value}))}/></Field></div><div className="md:col-span-2 flex justify-end"><button type="submit" disabled={prepareBusy||!futureDraft.items.length} className="rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{prepareBusy?"Salvando...":"Salvar minuta sem ativar"}</button></div></form>}</section>
    {!showArchived&&<details className="rounded-xl border border-border bg-card p-4" onToggle={e=>setServicesOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-semibold">Serviços vinculados</summary>
      {servicesOpen&&<div className="mt-3"><ContractServices contracts={contracts}/></div>}
    </details>}

    <div id="module-details" tabIndex={-1} aria-label="Filtros da carteira" className="atr-module-details-anchor flex flex-col gap-3 rounded-xl border border-border bg-card p-3 lg:flex-row lg:items-center">
      <label className="relative min-w-0 flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input aria-label="Buscar contrato ou cliente" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar contrato, cliente, serviço, responsável..." className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"/></label>
      <div className="flex flex-wrap gap-2">
        <label className="relative"><SlidersHorizontal size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><select aria-label="Status do contrato" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="h-10 rounded-md border border-input bg-background pl-9 pr-8 text-sm"><option value="all">Todos os status</option><option value="draft">Rascunho</option><option value="signed">Assinado</option><option value="active">Ativo</option><option value="expired">Encerrado/vencido</option><option value="cancelled">Cancelado</option><option value="legacy">Aguardando contrato</option><option value="rental">Locação</option></select></label>
        <select aria-label="Tipo de renovação" value={renewalFilter} onChange={e=>setRenewalFilter(e.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todas renovações</option><option value="manual">Manual</option><option value="automatic">Automática</option><option value="none">Sem renovação</option></select>
      </div>
    </div>

    <section className="atr-ops space-y-3" aria-label={showArchived?"Contratos arquivados":"Carteira por cliente"} data-testid="contract-client-cards">
      {groups.map(group=><section className="atr-ops-box" key={group.key}>
        <div className="atr-ops-paneltitle"><h2>{group.label}</h2><small>{group.rows.length} documento(s) neste filtro</small></div>
        <div className="atr-contract-grid">{group.rows.map(contract=>{
          const Icon=contract.icon||FileSignature,persistent=contract.rowType==="commercial_contract";
          return <article key={`${contract.rowType}-${contract.id}`} className="atr-ops-box" data-testid="contract-card">
            <div className="flex items-start gap-2"><span className="atr-ops-kpiico"><Icon size={16}/></span><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{contract.name||contract.type}</h3><small>{contract.displayId} · {contract.type}{persistent?` · v${contract.version||1}`:""}</small></div><span className={`rounded-full border px-2 py-1 text-[10px] ${badgeClass(contract.visualStatus)}`}>{statusLabel[contract.visualStatus]||"Status não informado"}</span></div>
            <dl><div><dt>Valor</dt><dd className="font-semibold">{showValue(contract.value,contractCurrency(contract))}</dd></div><div><dt>{persistent?"Fim da vigência":"Prazo"}</dt><dd>{fmtDate(contract.date)}</dd></div>
            {persistent&&<><div><dt>Renovação</dt><dd>{renewalLabel[contract.renewal_mode]||"Não informada"}</dd></div><div><dt>Responsável</dt><dd>{contract.owner_name||"Não definido"}</dd></div></>}</dl>
            {persistent&&<details className="mb-3 rounded-md border border-border px-2 py-1.5"><summary className="cursor-pointer">Vigência e próxima ação</summary><div className="mt-2 space-y-1"><small>Início: {fmtDate(contract.effective_start||contract.start_forecast)} · aviso: {contract.renewal_notice_days??"—"} dias antes</small><small>{contract.next_action_at?fmtDate(contract.next_action_at):"Sem próxima ação"}{contract.next_action_note?` · ${contract.next_action_note}`:""}</small>{contract.signed_at&&<small className="flex items-center gap-1"><CheckCircle2 size={12}/>Assinado em {fmtDate(contract.signed_at)}</small>}</div></details>}
            {showArchived&&persistent?<div className="flex justify-end"><button onClick={()=>restoreContract(contract)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-primary/30 px-3 text-xs font-semibold text-primary"><RotateCcw size={13}/> Restaurar</button></div>:persistent?<div className="flex flex-wrap justify-end gap-1.5">
                <button onClick={()=>openLifecycle(contract)} className="h-8 rounded-md border border-primary/30 px-2.5 text-xs font-semibold text-primary">Gerenciar</button>
                <button onClick={()=>createVersion(contract)} title="Criar nova versão" className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs font-semibold text-muted-foreground hover:text-primary"><Plus size={13}/> Versão</button>
                <RecordActions testIdPrefix={`contract-${contract.id}`} title={contract.title} text={`${contract.client_name} · ${contract.contract_number} · ${showValue(Number(contract.total),contractCurrency(contract))} · ${contract.status}`} document={documentFor(contract)}/>
                <button type="button" onClick={()=>contract.status==="draft"&&!contract.signed_at?deleteContract(contract):archiveContract(contract)} title={contract.status==="draft"&&!contract.signed_at?"Excluir rascunho definitivamente":"Retirar da lista ativa (arquivar; contrato assinado não pode ser excluído)"} className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs text-muted-foreground hover:text-destructive"><Archive size={13}/>{contract.status==="draft"&&!contract.signed_at?"Excluir":"Retirar"}</button>
              </div>:contract.rowType==="legacy_proposal"?<div className="flex justify-end"><button onClick={()=>syncOne(contract)} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground"><RefreshCw size={13}/> Gerar contrato</button></div>:<RecordActions testIdPrefix={`contract-${contract.id}`} title={contract.name} text={`${contract.client} · ${contract.type} · ${showValue(contract.value)}`} onEdit={()=>{window.location.href="/app/locacao";}}/>}
          </article>;
        })}</div>
      </section>)}
      {!filtered.length&&<div className="atr-ops-box grid justify-items-center gap-2 p-8 text-center"><ShieldCheck size={23}/><p>{loading?"Carregando contratos…":partial||showArchived&&!sources.archived?"Não foi possível confirmar todos os documentos.":showArchived?"Nenhum contrato arquivado neste filtro.":"Nenhum documento encontrado neste filtro."}</p></div>}
    </section>

    {editing&&<div className="fixed inset-0 z-[90] grid place-items-center overflow-hidden bg-black/80 p-3 backdrop-blur-sm">
      <form onSubmit={saveLifecycle} className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border p-5"><div><h2 className="font-display text-xl font-bold">Gerenciar contrato</h2><p className="mt-1 text-xs text-muted-foreground">{editing.contract_number} · {editing.client_name} · v{editing.version}</p></div><button type="button" onClick={()=>setEditing(null)}><X size={19}/></button></div>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          <Field label="Status operacional"><select value={lifecycle.status} onChange={e=>setLifecycle(v=>({...v,status:e.target.value}))} className={inputCls}><option value="draft">Rascunho</option><option value="signed">Assinado</option><option value="active">Ativo</option><option value="expired">Encerrado</option><option value="cancelled">Cancelado</option></select></Field>
          <Field label="Responsável"><input value={lifecycle.owner_name} onChange={e=>setLifecycle(v=>({...v,owner_name:e.target.value}))} placeholder="Responsável pelo contrato" className={inputCls}/></Field>
          <Field label="Início da vigência"><input type="date" value={lifecycle.effective_start||""} onChange={e=>setLifecycle(v=>({...v,effective_start:e.target.value}))} className={inputCls}/></Field>
          <Field label="Fim / renovação"><input type="date" value={lifecycle.effective_end||""} onChange={e=>setLifecycle(v=>({...v,effective_end:e.target.value}))} className={inputCls}/></Field>
          <Field label="Tipo de renovação"><select value={lifecycle.renewal_mode} onChange={e=>setLifecycle(v=>({...v,renewal_mode:e.target.value}))} className={inputCls}><option value="none">Sem renovação</option><option value="manual">Renovação manual</option><option value="automatic">Renovação automática</option></select></Field>
          <Field label="Avisar antes (dias)"><input type="number" min="0" max="365" value={lifecycle.renewal_notice_days} onChange={e=>setLifecycle(v=>({...v,renewal_notice_days:e.target.value}))} className={inputCls}/></Field>
          <Field label="Próxima ação"><input type="date" value={lifecycle.next_action_at||""} onChange={e=>setLifecycle(v=>({...v,next_action_at:e.target.value}))} className={inputCls}/></Field>
          <Field label="Descrição da próxima ação"><input value={lifecycle.next_action_note} onChange={e=>setLifecycle(v=>({...v,next_action_note:e.target.value}))} placeholder="Ex.: confirmar renovação, reajuste, novo escopo" className={inputCls}/></Field>
          <div className="md:col-span-2 rounded-xl border border-border bg-secondary/20 p-4 text-xs text-muted-foreground"><p><strong className="text-foreground">Valor:</strong> {showValue(Number(editing.total),contractCurrency(editing))}</p><p className="mt-1"><strong className="text-foreground">Pagamento:</strong> {editing.payment_terms||editing.payment_method||"A combinar"}</p><p className="mt-1"><strong className="text-foreground">Serviço:</strong> {editing.service_category||editing.title}</p><p className="mt-1"><strong className="text-foreground">Assinatura:</strong> {editing.signed_at?`assinada em ${fmtDate(editing.signed_at)} por ${editing.signer_name||"cliente"}`:"ainda não registrada"}</p></div>
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-4"><button type="button" onClick={()=>setEditing(null)} className="rounded-md border border-border px-4 py-2.5 text-sm font-semibold">Cancelar</button><button type="submit" disabled={saving} className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving?"Salvando...":"Salvar gestão do contrato"}</button></div>
      </form>
    </div>}
  </div>;
}
