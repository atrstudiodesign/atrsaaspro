import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, MousePointerClick, Eye, Target, CircleDollarSign, RefreshCw, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { http, apiError, brlFull } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";

const pct=(n)=>`${Number(n||0).toFixed(2)}%`;
export default function TrafegoPago(){
 const [data,setData]=useState(null),[loading,setLoading]=useState(true);
 const load=async()=>{setLoading(true);try{const {data}=await http.get("/growth/traffic-summary");setData(data||{})}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível carregar o tráfego pago."))}finally{setLoading(false)}};
 useEffect(()=>{load()},[]);
 const totals=data?.totals||{};
 const campaigns=useMemo(()=>data?.campaigns||[],[data?.campaigns]);
 const accounts=useMemo(()=>data?.accounts||[],[data?.accounts]);
 const platform=useMemo(()=>{const map={};for(const a of accounts){if(!map[a.platform])map[a.platform]={accounts:0,campaigns:0,spend:0};map[a.platform].accounts++;for(const c of campaigns.filter(x=>x.ad_account_id===a.id)){map[a.platform].campaigns++;map[a.platform].spend+=Number(c.total_spent||0)}}return Object.entries(map)},[accounts,campaigns]);
 return <div className="rise space-y-6">
  <PageHeader title="Tráfego Pago" subtitle="Meta Ads + Google Ads: investimento, cliques, conversões, CPL e ROAS em uma visão única." action={<button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold"><RefreshCw size={14} className={loading?"animate-spin":""}/>Atualizar</button>}/>
  <ModuleOverview loading={loading} cards={[["Contas cadastradas",countRows(accounts)],["Campanhas cadastradas",countRows(campaigns)],["Plataformas com contas",countRows(platform)]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
   {[["Investimento",brlFull(totals.spend),CircleDollarSign],["Impressões",Number(totals.impressions||0).toLocaleString("pt-BR"),Eye],["Cliques",Number(totals.clicks||0).toLocaleString("pt-BR"),MousePointerClick],["CTR",pct(totals.ctr),BarChart3],["Conversões",Number(totals.conversions||0).toLocaleString("pt-BR"),Target],["ROAS",Number(totals.roas||0).toFixed(2)+"x",Target]].map(([l,v,I])=><div key={l} className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between"><p className="text-[10px] uppercase tracking-[.08em] text-muted-foreground">{l}</p><I size={14} className="text-primary"/></div><p className="mt-2 font-display text-xl font-bold">{v}</p></div>)}
  </div>
  <div className="grid gap-4 lg:grid-cols-3">
   {platform.map(([name,x])=><div key={name} className="rounded-xl border border-border bg-card p-5"><div className="flex items-center justify-between"><div><p className="text-sm font-semibold">{name==="google_ads"?"Google Ads":name==="meta_ads"?"Meta Ads":name}</p><p className="mt-1 text-xs text-muted-foreground">{x.accounts} conta(s) · {x.campaigns} campanha(s)</p></div><BarChart3 size={18} className="text-primary"/></div><p className="mt-4 font-mono text-xl font-bold">{brlFull(x.spend)}</p></div>)}
   {!platform.length&&<div className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground lg:col-span-3">Nenhuma conta de anúncios cadastrada ainda.</div>}
  </div>
  <section className="rounded-xl border border-border bg-card"><div className="flex items-center justify-between border-b border-border p-4"><div><h2 className="font-display font-semibold">Campanhas</h2><p className="text-xs text-muted-foreground">Métricas consolidadas dos últimos 30 dias quando houver histórico diário.</p></div><a href="/app/campanhas" className="inline-flex items-center gap-2 text-xs font-semibold text-primary">Gerenciar campanhas <ExternalLink size={12}/></a></div>
   <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-sm"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[10px] uppercase tracking-[.08em] text-muted-foreground"><th className="px-4 py-3">Campanha</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Investimento</th><th className="px-4 py-3">Impressões</th><th className="px-4 py-3">Cliques</th><th className="px-4 py-3">Conversões</th><th className="px-4 py-3">CTR</th><th className="px-4 py-3">CPC</th><th className="px-4 py-3">ROAS</th></tr></thead><tbody>
    {campaigns.map(c=><tr key={c.id} className="border-b border-border/60"><td className="px-4 py-3 font-semibold">{c.campaign_name}</td><td className="px-4 py-3 text-xs">{c.status}</td><td className="px-4 py-3 font-mono">{brlFull(c.total_spent)}</td><td className="px-4 py-3">{Number(c.impressions||0).toLocaleString("pt-BR")}</td><td className="px-4 py-3">{Number(c.clicks||0).toLocaleString("pt-BR")}</td><td className="px-4 py-3">{Number(c.conversions||0).toLocaleString("pt-BR")}</td><td className="px-4 py-3">{pct(c.ctr)}</td><td className="px-4 py-3">{brlFull(c.cpc)}</td><td className="px-4 py-3">{Number(c.roas||0).toFixed(2)}x</td></tr>)}
    {!loading&&!campaigns.length&&<tr><td colSpan={9} className="p-10 text-center text-muted-foreground">Cadastre contas e campanhas para alimentar esta visão.</td></tr>}
   </tbody></table></div>
  </section>
  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs text-muted-foreground"><strong className="text-foreground">Sincronização:</strong> o módulo já aceita métricas Google/Meta e histórico diário. A sincronização automática entra em operação assim que as credenciais oficiais da plataforma forem configuradas em Integrações.</div>
 </div>;
}