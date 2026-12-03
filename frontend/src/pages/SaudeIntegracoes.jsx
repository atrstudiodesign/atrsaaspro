import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Database, CreditCard, MessageCircle, ShieldCheck, RefreshCw, Server, PlugZap } from "lucide-react";
import { http } from "@/lib/api";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";
import { PageHeader } from "@/components/ui-kit";

const okTone="bg-primary/10 text-primary";
const warnTone="bg-amber-500/10 text-amber-500";
const badTone="bg-destructive/10 text-destructive";
function Status({label,state,detail,icon:Icon}){const tone=state==="ok"?okTone:state==="warn"?warnTone:badTone;return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 font-display text-lg font-bold">{state==="ok"?"Operacional":state==="warn"?"Atenção":"Indisponível"}</p><p className="mt-1 text-[11px] leading-4 text-muted-foreground">{detail}</p></div><span className={"flex h-9 w-9 items-center justify-center rounded-lg "+tone}><Icon size={16}/></span></div></div>}

export default function SaudeIntegracoes(){
 const [data,setData]=useState(null),[loading,setLoading]=useState(true);
 const load=async()=>{setLoading(true);const started=Date.now();const [health,integrations,tenant,billing]=await Promise.allSettled([
   fetch(FUNCTIONS_BASE+"/health-api").then(async r=>({ok:r.ok,status:r.status,body:await r.json().catch(()=>({}))})),
   http.get("/integrations"),
   http.get("/tenant-profile"),
   http.get("/billing/status"),
 ]);
 const elapsed=Date.now()-started;
 const value=(x)=>x.status==="fulfilled"?x.value:null;
 setData({health:value(health),integrations:value(integrations)?.data||null,tenant:value(tenant)?.data||null,billing:value(billing)?.data||null,failed:[["health",health],["integrations",integrations],["tenant",tenant],["billing",billing]].filter(([,x])=>x.status==="rejected").map(([n])=>n),elapsed});setLoading(false);};
 useEffect(()=>{load()},[]);
 const view=useMemo(()=>{if(!data)return null;const h=data.health;const integ=data.integrations||{};const wa=integ.whatsapp||{};const asaas=integ.asaas||{};const healthOk=Boolean(h?.ok&&h?.body?.status==="ok");const waComplete=Boolean(wa.access_token_configured&&wa.verify_token_configured&&wa.app_secret_configured);const asaasConfigured=Boolean(asaas.api_key_configured);const sessionOk=Boolean(data.tenant?.id||data.tenant?.name);const billingOk=Boolean(data.billing);return{healthOk,waComplete,asaasConfigured,sessionOk,billingOk,wa,asaas}},[data]);
 if(loading&&!data)return <div className="py-20 text-center text-sm text-muted-foreground">Verificando serviços…</div>;
 return <div className="rise space-y-6"><PageHeader title="Saúde & integrações" subtitle="Estado operacional dos serviços críticos sem expor credenciais." action={<button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50"><RefreshCw size={14} className={loading?"animate-spin":""}/>Verificar agora</button>}/>
  <ModuleOverview loading={loading} cards={[["Serviço de dados",data?.health?(view?.healthOk?"Operacional":"Não confirmado"):null],["Sessão da empresa",view?.sessionOk?"Validada":null],["WhatsApp",view?.waComplete?"Configurado":null],["Billing",view?.billingOk?"Disponível":null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

 {data?.failed?.length>0&&<div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4"><div className="flex gap-3"><AlertTriangle size={17} className="mt-0.5 text-amber-500"/><div><p className="text-sm font-semibold text-amber-500">Verificação parcial</p><p className="mt-1 text-xs text-muted-foreground">Não foi possível confirmar: {data.failed.join(", ")}. Nenhum segredo foi lido ou exibido.</p></div></div></div>}
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
   <Status label="Supabase / Edge Functions" state={view?.healthOk?"ok":"bad"} detail={view?.healthOk?"health-api respondeu status ok":"Health endpoint não confirmou operação"} icon={Database}/>
   <Status label="Sessão e tenant" state={view?.sessionOk?"ok":"bad"} detail={view?.sessionOk?"Perfil da empresa ativa respondeu corretamente":"Tenant-profile não respondeu"} icon={ShieldCheck}/>
   <Status label="Cobrança da plataforma" state={view?.billingOk?"ok":"warn"} detail={view?.billingOk?"Endpoint de billing respondeu":"Billing não pôde ser confirmado"} icon={CreditCard}/>
   <Status label="WhatsApp Cloud API" state={view?.waComplete?"ok":"warn"} detail={view?.waComplete?"Credenciais obrigatórias registradas":"Configuração ainda incompleta"} icon={MessageCircle}/>
   <Status label="ASAAS" state={view?.asaasConfigured?"ok":"warn"} detail={view?.asaasConfigured?("Chave configurada · "+(view?.asaas?.environment||"ambiente definido")):"API Key ainda não confirmada"} icon={PlugZap}/>
   <Status label="Tempo da verificação" state={(data?.elapsed||0)<5000?"ok":"warn"} detail={(data?.elapsed||0)+" ms para validar os serviços desta tela"} icon={Server}/>
 </div>
 <section className="rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-2"><Activity size={16} className="text-primary"/><h2 className="font-display font-semibold">Diagnóstico</h2></div><div className="mt-4 grid gap-3 md:grid-cols-2">
   <div className="rounded-lg border border-border bg-background p-4"><p className="text-[10px] font-semibold uppercase tracking-[.1em] text-muted-foreground">WhatsApp</p><p className="mt-2 text-sm font-semibold">{view?.wa?.display_phone||"Número não informado"}</p><p className="mt-1 text-xs text-muted-foreground">Phone Number ID: {view?.wa?.phone_number_id?"configurado":"pendente"} · Business Account: {view?.wa?.business_account_id?"configurado":"pendente"}</p></div>
   <div className="rounded-lg border border-border bg-background p-4"><p className="text-[10px] font-semibold uppercase tracking-[.1em] text-muted-foreground">ASAAS</p><p className="mt-2 text-sm font-semibold">{view?.asaas?.environment||"Não configurado"}</p><p className="mt-1 text-xs text-muted-foreground">API Key: {view?.asaas?.api_key_configured?"configurada":"pendente"} · Webhook: {view?.asaas?.webhook_token_configured?"configurado":"pendente"}</p></div>
 </div></section>
 <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-primary"><CheckCircle2 size={14}/> Regra de segurança</div><p className="mt-2">Esta tela mostra somente estados e metadados seguros. Chaves, tokens, senhas e secrets não são retornados para o navegador.</p></div></div>
}