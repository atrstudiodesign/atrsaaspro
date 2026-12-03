import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Database, CreditCard, MessageCircle, ShieldCheck, RefreshCw, Server, PlugZap, GitBranch, ChartNoAxesCombined as ChartIcon } from "lucide-react";
import { http } from "@/lib/api";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";
import { useAuth } from "@/context/AuthContext";
import { PageHeader } from "@/components/ui-kit";
import { barSamples,integrationStates } from "@/features/integration-health/model.mjs";

const statusText={ok:"Confirmado",warn:"Pendente",pending:"Em andamento",bad:"Falhou",unknown:"Não confirmado",configured:"Configurado"};
const tones={ok:"bg-primary/10 text-primary",configured:"bg-primary/10 text-primary",warn:"bg-amber-500/10 text-amber-500",pending:"bg-amber-500/10 text-amber-500",bad:"bg-destructive/10 text-destructive",unknown:"bg-secondary text-muted-foreground"};
function Status({label,state,detail,icon:Icon}) {
 return <article className="rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 font-display text-lg font-bold">{statusText[state]}</p><p className="mt-1 break-words text-xs leading-4 text-muted-foreground">{detail}</p></div><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tones[state]}`}><Icon aria-hidden size={16}/></span></div></article>;
}
const api=async path=>(await http.get(path,{timeout:8500})).data;
const httpJson=async (url,{allowUnhealthy=false}={})=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(8500)});
 if(!r.ok&&!(allowUnhealthy&&r.status===503)) throw new Error("Respondeu com erro");
 const body=await r.json();return allowUnhealthy?{body}:body;
};
const checks=[
 ["health","Supabase",()=>httpJson(FUNCTIONS_BASE+"/health-api",{allowUnhealthy:true})],
 ["integrations","Configuração de integrações",()=>api("/integrations")],
 ["tenant","Empresa ativa",()=>api("/tenant-profile")],
 ["billing","Cobrança",()=>api("/billing/status")],
 ["release","Deploy e GitHub",()=>httpJson("/api/release-health")],
 ["google","Diagnóstico do Google",()=>api("/google-insights?mode=diagnostics")],
];
const googleLabels={analytics:"Analytics 4",search_console:"Search Console",ads:"Google Ads",business_profile:"Perfil da Empresa"};

export default function SaudeIntegracoes(){
 const {user}=useAuth();
 return <TenantHealth key={user?.tenant_id}/>;
}

function TenantHealth(){
 const [results,setResults]=useState(null),[loading,setLoading]=useState(true),[checkedAt,setCheckedAt]=useState(null);
 const load=useCallback(async()=>{
  setLoading(true);
  const batch=await Promise.all(checks.map(async ([id,label,request])=>{
   const start=performance.now();
   try{const value=await request();return {id,label,value,elapsed:Math.round(performance.now()-start),failed:id==="health"&&value?.body?.status!=="ok"};}
   catch{return {id,label,elapsed:Math.round(performance.now()-start),failed:true};}
  }));
  setResults(batch);setCheckedAt(new Date());setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 const values=useMemo(()=>Object.fromEntries((results||[]).map(x=>[x.id,x.value])),[results]);
 const view=useMemo(()=>integrationStates(values),[values]);
 const failed=(results||[]).filter(x=>x.failed);
 const bars=barSamples(results||[]),slowest=Math.max(1,...bars.map(x=>x.elapsed));
 const commit=values.release?.deployment?.sha;
 const details={
  billing:"Resposta do serviço interno de cobrança. Não testa pagamentos.",
  asaas:view.asaas==="configured"?"Configuração registrada; nenhum pagamento foi testado.":"O SaaS não confirmou a configuração do Asaas.",
  whatsapp:view.whatsapp==="configured"?"Configuração registrada; nenhum envio foi testado.":"O SaaS não confirmou a configuração do WhatsApp.",
 };
 return <div className="rise space-y-5">
  <PageHeader title="Saúde & integrações" subtitle="Veja o que foi verificado, o que só está configurado e o que ainda pede atenção." action={<button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50"><RefreshCw size={14} className={loading?"motion-safe:animate-spin":""}/>Verificar agora</button>}/>
  <ModuleOverview title="Visão geral da operação" loading={loading} cards={[["Banco",results?statusText[view.supabase]:null],["Vercel",results?statusText[view.vercel]:null],["GitHub",results?statusText[view.git]:null],["Google",values.google?`${Object.values(view.google).filter(s=>s==="configured").length} de 4 configurados`:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do diagnóstico"/>
  {checkedAt&&<p role="status" className="text-xs text-muted-foreground">Última checagem: {checkedAt.toLocaleString("pt-BR")}.</p>}
  {!!failed.length&&<div role="status" className="flex gap-2 rounded-lg border border-amber-500/30 p-3 text-xs"><AlertTriangle size={16} className="shrink-0 text-amber-500"/>Verificação parcial: {failed.map(x=>x.label).join(", ")}.</div>}
  <section aria-label="Infraestrutura" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
   <Status label="Supabase" state={view.supabase} detail="O teste consulta o banco pelo serviço de saúde." icon={Database}/>
   <Status label="Empresa ativa" state={view.tenant} detail={view.tenant==="ok"?"O perfil da empresa respondeu à sessão atual.":"O perfil da empresa ainda não foi confirmado."} icon={ShieldCheck}/>
   <Status label="Vercel" state={view.vercel} detail={commit?`Código em produção: ${commit.slice(0,7)}.`:"O deploy não informou um commit de produção verificável."} icon={Server}/>
   <Status label="GitHub" state={view.git} detail={values.release?.git?.checks?.length?`${values.release.git.checks.length} fluxo(s) do commit publicado.`:"Não houve leitura conclusiva das checagens do commit publicado."} icon={GitBranch}/>
  </section>
  <section aria-label="Integrações Google" className="rounded-xl border border-border bg-card p-4">
   <h2 className="font-display font-semibold">Integrações Google</h2><p className="mt-1 text-xs text-muted-foreground">Estado da autorização e da configuração, não uma consulta ao Google em tempo real.</p>
   <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(googleLabels).map(([key,label])=><Status key={key} label={label} state={view.google[key]} detail={key==="business_profile"?"Autorização e ficha vinculada.":"Autorização e origem de métricas selecionada."} icon={ChartIcon}/>)}</div>
   {values.google?.automatic_collection_active===false&&<p className="mt-3 text-xs text-muted-foreground">A fila diária ainda não tem coleta automática confirmada.</p>}
  </section>
  <section aria-label="Integrações operacionais" className="grid gap-2 sm:grid-cols-3">
   <Status label="Cobrança da plataforma" state={view.billing} detail={details.billing} icon={CreditCard}/>
   <Status label="Asaas" state={view.asaas} detail={details.asaas} icon={PlugZap}/>
   <Status label="WhatsApp" state={view.whatsapp} detail={details.whatsapp} icon={MessageCircle}/>
  </section>
  <section aria-labelledby="health-response-times" className="rounded-xl border border-border bg-card p-4">
   <div className="flex items-center gap-2"><Activity size={16} className="text-primary"/><h2 id="health-response-times" className="font-display font-semibold">Tempo desta verificação</h2></div>
   <p className="mt-1 text-xs text-muted-foreground">Medições deste acesso ao painel. Uma tentativa com erro fica destacada e não conta como resposta saudável.</p>
   <ul className="mt-3 space-y-2">{bars.map(row=><li key={row.id}><div className="flex justify-between gap-2 text-xs"><span>{row.label}{row.failed?" (falhou)":""}</span><span className="font-mono">{row.elapsed} ms</span></div><div aria-hidden className="mt-1 h-1.5 rounded bg-secondary"><div className={`h-full rounded ${row.failed?"bg-destructive":"bg-primary"}`} style={{width:`${Math.max(1,Math.round(row.elapsed/slowest*100))}%`}}/></div></li>)}</ul>
  </section>
  <p className="flex items-start gap-2 text-xs text-muted-foreground"><CheckCircle2 size={15} className="shrink-0 text-primary"/>A verificação é de leitura. Não mostra chaves nem executa campanhas, cobranças ou coletas.</p>
 </div>;
}
