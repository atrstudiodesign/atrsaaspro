import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Database, CreditCard, MessageCircle, ShieldCheck, RefreshCw, Server, PlugZap, GitBranch, ChartNoAxesCombined as ChartIcon } from "lucide-react";
import { http } from "@/lib/api";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";
import { useAuth } from "@/context/AuthContext";
import { PageHeader } from "@/components/ui-kit";
import { Link } from "react-router-dom";
import { integrationWorkspaceKey } from "@/features/integration-directory/model.mjs";
import { barSamples,integrationStates,googleHealth,stampBrazil,requestFailure,scopedHealth } from "@/features/integration-health/model.mjs";

const statusText={ok:"Operacional",warn:"Pendente",pending:"Em andamento",bad:"Falhou",unknown:"Não confirmado",configured:"Configurado",stale:"Atrasado",empty:"Sem dados",blocked:"Acesso bloqueado",limited:"Limite atingido",partial:"Dados parciais",loading:"Consultando"};
const tones={ok:"bg-primary/10 text-primary",configured:"bg-secondary text-muted-foreground",warn:"bg-amber-500/10 text-amber-500",pending:"bg-amber-500/10 text-amber-500",bad:"bg-destructive/10 text-destructive",unknown:"bg-secondary text-muted-foreground",stale:"bg-amber-500/10 text-amber-500",empty:"bg-secondary text-muted-foreground",blocked:"bg-amber-500/10 text-amber-500",limited:"bg-amber-500/10 text-amber-500",partial:"bg-amber-500/10 text-amber-500",loading:"bg-secondary text-muted-foreground"};
function Status({label,state,detail,source,stamp,period,icon:Icon,to}) {
 return <article className="min-w-0 rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 break-words font-display text-lg font-bold">{statusText[state]||statusText.unknown}</p><p className="mt-1 break-words text-xs leading-4 text-muted-foreground">{detail}</p></div><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tones[state]||tones.unknown}`}><Icon aria-hidden size={16}/></span></div><div className="mt-3 space-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground"><p>Fonte: {source}</p>{stamp&&<p>{stampBrazil(stamp)||"Horário não confirmado"} · Brasília</p>}{period&&<p>{period}</p>}{to&&<Link className="inline-block min-h-8 pt-2 font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" to={to}>Abrir detalhes →</Link>}</div></article>;
}
const api=async (path,signal)=>(await http.get(path,{timeout:8500,signal})).data;
const httpJson=async (url,{allowUnhealthy=false,signal}={})=>{
 const controller=new AbortController(),abort=()=>controller.abort();
 if(signal.aborted)abort(); else signal.addEventListener("abort",abort,{once:true});
 const timer=setTimeout(abort,8500);
 try{
 const r=await fetch(url,{signal:controller.signal,cache:"no-store"});
 if(!r.ok&&!(allowUnhealthy&&r.status===503)) throw Object.assign(new Error("Respondeu com erro"),{status:r.status});
 const body=await r.json();return allowUnhealthy?{body}:body;
 }finally{clearTimeout(timer);signal.removeEventListener("abort",abort);}
};
const checks=[
 ["health","Supabase",signal=>httpJson(FUNCTIONS_BASE+"/health-api",{allowUnhealthy:true,signal})],
 ["integrations","Configuração de integrações",signal=>api("/integrations",signal)],
 ["tenant","Empresa ativa",signal=>api("/tenant-profile",signal)],
 ["billing","Cobrança",signal=>api("/billing/status",signal)],
 ["release","Deploy e GitHub",signal=>httpJson("/api/release-health",{signal})],
 ["google","Diagnóstico do Google",signal=>api("/google-insights?mode=diagnostics",signal)],
];
const googleLabels={analytics:"Analytics 4",search_console:"Search Console",ads:"Google Ads",business_profile:"Perfil da Empresa"};

export default function SaudeIntegracoes(){
 const {user}=useAuth();
 return <TenantHealth key={integrationWorkspaceKey(user)} user={user}/>;
}

function TenantHealth({user}){
 const [results,setResults]=useState(null),[loading,setLoading]=useState(true),[checkedAt,setCheckedAt]=useState(null);
 const activeRequest=useRef(null);
 const load=useCallback(async()=>{
  activeRequest.current?.abort();const controller=new AbortController();activeRequest.current=controller;
  setResults(null);setCheckedAt(null);setLoading(true);
  const owner=user?.is_super_admin===true&&user?.email?.toLowerCase()==="tramposshop@gmail.com";
  const requested=owner?[...checks,["hunter","Caçador de Leads",signal=>api("/hunter/connections",signal)]]:checks;
  const batch=await Promise.all(requested.map(async ([id,label,request])=>{
   const start=performance.now();
   try{const value=await request(controller.signal);return {id,label,value,stamp:new Date(),elapsed:Math.round(performance.now()-start),failed:id==="health"&&value?.body?.status!=="ok"};}
   catch(error){return {id,label,stamp:new Date(),elapsed:Math.round(performance.now()-start),failed:true,failure:requestFailure(error)};}
  }));
  if(controller.signal.aborted)return;
  // Re-read active workspace after the parallel checks: a switch invalidates all private evidence.
  try{const confirmation=await api("/tenant-profile",controller.signal);if(confirmation?.id!==user?.tenant_id||batch.find(x=>x.id==="tenant")?.value?.id!==confirmation.id)batch.find(x=>x.id==="tenant").value=null;}
  catch{batch.find(x=>x.id==="tenant").value=null;}
  if(controller.signal.aborted)return;
  setResults(batch);setCheckedAt(new Date());setLoading(false);
 },[user?.email,user?.is_super_admin,user?.tenant_id]);
 useEffect(()=>{void load();return ()=>activeRequest.current?.abort();},[load]);
 const values=useMemo(()=>{
  return scopedHealth(results,user?.tenant_id);
 },[results,user?.tenant_id]);
 const view=useMemo(()=>integrationStates(values),[values]);
 const failed=(results||[]).filter(x=>x.failed);
 const bars=barSamples(results||[]),slowest=Math.max(1,...bars.map(x=>x.elapsed));
 const commit=values.release?.deployment?.sha;
 const row=id=>results?.find(x=>x.id===id);
 const state=(id,fallback)=>loading?"loading":row(id)?.failure||fallback;
 const checked=id=>row(id)?.stamp;
 const configDetail=state=>state==="configured"?"Configuração registrada. Não é uma prova de operação.":state==="bad"?"A configuração registra falha ou acesso expirado.":"Configuração completa não confirmada.";
 const isOwner=user?.is_super_admin===true&&user?.email?.toLowerCase()==="tramposshop@gmail.com";
 const details={
  billing:"Resposta do serviço interno de cobrança. Não testa pagamentos.",
  asaas:"Nenhum pagamento foi criado ou testado. Consulte vínculos comprovados no Financeiro.",
 };
 return <div className="rise space-y-5">
  <PageHeader title="Saúde & integrações" subtitle="Veja o que foi verificado, o que só está configurado e o que ainda pede atenção." action={<button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50"><RefreshCw size={14} className={loading?"motion-safe:animate-spin":""}/>Verificar agora</button>}/>
  <ModuleOverview title="Visão geral da operação" loading={loading} cards={[["Banco",results?statusText[state("health",view.supabase)]:null],["Vercel",results?statusText[state("release",view.vercel)]:null],["GitHub",results?statusText[state("release",view.git)]:null],["Google",values.google?`${Object.values(view.google).filter(s=>s==="ok").length} de 3 com coleta completa`:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do diagnóstico"/>
  {checkedAt&&<p role="status" className="text-xs text-muted-foreground">Última checagem: {stampBrazil(checkedAt)+" · Brasília"}.</p>}
  {!!failed.length&&<div role="status" className="flex gap-2 rounded-lg border border-amber-500/30 p-3 text-xs"><AlertTriangle size={16} className="shrink-0 text-amber-500"/>Verificação parcial: {failed.map(x=>x.label).join(", ")}.</div>}
  {results&&!values.tenant&&<p role="alert" className="rounded-lg border border-amber-500/30 p-3 text-xs">A empresa ativa não foi confirmada; os dados privados foram ocultados. Revise a sessão e tente novamente.</p>}
  <p className="text-xs text-muted-foreground">Operacional = evidência do teste indicado. Configurado = credencial ou vínculo registrado, sem operação comprovada. Atrasado = coleta Google superior a 36h. Sem dados = resposta sem linhas diárias.</p>
  <section aria-label="Infraestrutura" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
   <Status label="Supabase" state={state("health",view.supabase)} source="health-api · base SaaS" stamp={values.health?.body?.checked_at||checked("health")} detail="O teste consulta o banco pelo serviço de saúde." icon={Database}/>
   <Status label="Empresa ativa" state={state("tenant",view.tenant)} source="Perfil da empresa ativa" stamp={checked("tenant")} detail={view.tenant==="ok"?"O perfil da empresa respondeu à sessão atual.":"O perfil da empresa ainda não foi confirmado."} icon={ShieldCheck}/>
   <Status label="Vercel" state={state("release",view.vercel)} source="Metadados Vercel" stamp={checked("release")} detail={commit?`Código em produção: ${commit.slice(0,7)}.`:"O deploy não informou um commit de produção verificável."} icon={Server}/>
   <Status label="GitHub" state={state("release",view.git)} source="GitHub Actions do mesmo commit" stamp={checked("release")} detail={values.release?.git?.checks?.length?`${values.release.git.checks.length} fluxo(s) do commit publicado.`:"Não houve leitura conclusiva das checagens do commit publicado."} icon={GitBranch}/>
  </section>
  <section aria-label="Integrações Google" className="rounded-xl border border-border bg-card p-4">
   <h2 className="font-display font-semibold">Integrações Google</h2><p className="mt-1 text-xs text-muted-foreground">Mesma evidência de sincronização da Conta Google. Dados históricos, não uma consulta ao provedor em tempo real.</p>
   <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(googleLabels).map(([key,label])=>{const h=googleHealth(key,values.google?.sources?.[key]);return <Status key={key} label={label} state={state("google",h.state)} detail={h.detail} source="Diagnóstico Google · empresa ativa" stamp={h.stamp||checked("google")} period={h.periodStart&&h.periodEnd?`${h.periodStart} a ${h.periodEnd} · dados até ${h.reportedThrough||"não confirmado"}`:null} icon={ChartIcon} to="/app/conta-google"/>;})}</div>
   {typeof values.google?.automatic_collection_active==="boolean"&&<p className="mt-3 text-xs text-muted-foreground">Executor diário: {values.google.automatic_collection_active?"ativo; verifique a coleta de cada fonte acima.":"coleta automática não confirmada."}</p>}
  </section>
  <section aria-label="Integrações operacionais" className="grid gap-2 sm:grid-cols-3">
   <Status label="Cobrança da plataforma" state={state("billing",view.billing)} source="billing-api · empresa ativa" stamp={checked("billing")} detail={details.billing} icon={CreditCard}/>
   {user?.is_super_admin&&<Status label="Asaas" state={state("integrations",view.asaas)} detail={configDetail(view.asaas)+" "+details.asaas} source="Configuração da plataforma" stamp={values.integrations?.asaas?.updated_at} icon={PlugZap} to="/app/financeiro"/>}
   <Status label="WhatsApp" state={state("integrations",view.whatsapp)} detail={configDetail(view.whatsapp)+" Nenhum envio testado."} source="Configuração WhatsApp · empresa ativa" stamp={values.integrations?.whatsapp?.updated_at} icon={MessageCircle} to="/app/integracoes"/>
   <Status label="Mercado Pago" state={state("integrations",view.mercado_pago)} detail={configDetail(view.mercado_pago)} source="Integrações da empresa ativa" stamp={values.integrations?.tenant_integrations?.find(r=>r.provider==="mercado_pago")?.updated_at} icon={CreditCard} to="/app/integracoes"/>
   {user?.is_super_admin&&<><Status label="E-mail transacional" state={state("integrations",view.email)} detail={configDetail(view.email)+(values.integrations?.email?.sending_status==="domain_verified"?" Domínio do remetente verificado.":" Domínio do remetente não confirmado.")+" Nenhum e-mail enviado."} source="Configuração da plataforma" stamp={values.integrations?.email?.updated_at} icon={MessageCircle} to="/app/integracoes"/><Status label="Meta Ads" state={state("integrations",view.meta)} detail={configDetail(view.meta)+" Nenhum anúncio consultado ou alterado."} source="Configuração da plataforma" stamp={values.integrations?.meta_ads?.updated_at} icon={ChartIcon} to="/app/integracoes"/></>}
  </section>
  {isOwner&&<section aria-label="Ferramentas do Super Admin" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
   <Status label="Caçador de Leads" state={state("hunter",values.hunter?.ai_ready===true?"configured":values.hunter?"warn":"unknown")} detail={values.hunter?.ai_ready===true?"IA configurada; não houve consulta ou consumo de créditos nesta verificação.":"IA ainda não confirmada. Nenhuma pesquisa foi executada."} source="Conexões do Caçador · consulta de configuração" stamp={checked("hunter")} icon={Activity} to="/app/cacador-leads"/>
   <Status label="Engajar" state="unknown" detail="Entregabilidade e resposta precisam de evidência no módulo. Nenhum envio executado." source="Status próprio do módulo" icon={MessageCircle} to="/app/engajar"/>
   <Status label="Bella / ATR OS / Adega" state="unknown" detail="A saúde e os dados de cada ativo são revisados separadamente no Command Center. Não herdam dados da empresa ativa." source="Super Admin · Command Center" icon={Database} to="/app/super-admin"/>
   <Status label="Social Studio" state="unknown" detail="Valide as autorizações e os resultados no próprio módulo. Nenhum post criado ou publicado." source="Status próprio do módulo" icon={ChartIcon} to="/app/social-studio"/>
  </section>}
  <section aria-labelledby="health-response-times" className="rounded-xl border border-border bg-card p-4">
   <div className="flex items-center gap-2"><Activity size={16} className="text-primary"/><h2 id="health-response-times" className="font-display font-semibold">Tempo desta verificação</h2></div>
   <p className="mt-1 text-xs text-muted-foreground">Medições deste acesso ao painel. Uma tentativa com erro fica destacada e não conta como resposta saudável.</p>
   <ul className="mt-3 space-y-2">{bars.map(row=><li key={row.id}><div className="flex justify-between gap-2 text-xs"><span>{row.label}{row.failed?" (falhou)":""}</span><span className="font-mono">{row.elapsed} ms</span></div><div aria-hidden className="mt-1 h-1.5 rounded bg-secondary"><div className={`h-full rounded ${row.failed?"bg-destructive":"bg-primary"}`} style={{width:`${Math.max(1,Math.round(row.elapsed/slowest*100))}%`}}/></div></li>)}</ul>
  </section>
  <p className="flex items-start gap-2 text-xs text-muted-foreground"><CheckCircle2 size={15} className="shrink-0 text-primary"/>A verificação é de leitura. Não mostra chaves nem executa campanhas, cobranças ou coletas.</p>
 </div>;
}
