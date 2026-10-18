import { useEffect, useState } from "react";
import { Chrome, CheckCircle2, AlertTriangle, RefreshCw, Link2Off, ShieldCheck, BarChart3, Search, LineChart } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";

export default function ContaGoogle(){
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
 const [ids,setIds]=useState({gsc_property:"",ga4_property:"",ads_customer_id:""}),[insights,setInsights]=useState(null),[syncing,setSyncing]=useState(false);
 const load=async()=>{setLoading(true);try{const {data}=await http.get("/google-oauth/status");setData(data||{})}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível verificar a Conta Google."))}finally{setLoading(false)}};
 useEffect(()=>{const p=new URLSearchParams(window.location.search);if(p.get("google_connected"))toast.success("Conta Google conectada com sucesso.");if(p.get("google_error"))toast.error("Falha ao conectar Google: "+p.get("google_error"));if(p.has("google_connected")||p.has("google_error"))window.history.replaceState({},"",window.location.pathname);load()},[]);
 const connect=async()=>{setWorking(true);try{const {data}=await http.post("/google-oauth/start",{redirect_to:"/app/conta-google"});if(!data?.authorization_url)throw new Error("URL de autorização não retornada.");window.location.assign(data.authorization_url)}catch(e){toast.error(apiError(e.response?.data?.error||e.message,"Não foi possível iniciar o OAuth Google."));setWorking(false)}};
 const disconnect=async()=>{if(!window.confirm("Desconectar a Conta Google desta empresa?"))return;setWorking(true);try{await http.delete("/google-oauth/disconnect");toast.success("Conta Google desconectada");await load()}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível desconectar."))}finally{setWorking(false)}};
 const sync=async()=>{setSyncing(true);try{const params=new URLSearchParams(ids);const {data:result}=await http.get("/google-insights?"+params.toString());setInsights(result);if(result?.requires_reconnect)toast.error(result.message||"Reconecte a conta Google");else toast.success("Consulta das APIs Google concluída");}catch(e){toast.error(apiError(e.response?.data?.error,"Falha ao sincronizar as métricas."))}finally{setSyncing(false)}};
 const connected=data?.status==="connected";
 return <div className="rise space-y-6">
  <PageHeader title="Conta Google" subtitle="OAuth seguro para Google Ads, Analytics 4 e Search Console, isolado por empresa." action={<button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold"><RefreshCw size={14} className={loading?"animate-spin":""}/>Atualizar</button>}/>
  <section className={`rounded-xl border p-6 ${connected?"border-primary/30 bg-primary/5":"border-border bg-card"}`}>
   <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
    <div className="flex items-start gap-4"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-black"><Chrome size={25}/></span><div><div className="flex items-center gap-2"><h2 className="font-display text-lg font-bold">{connected?"Google conectado":"Google não conectado"}</h2>{connected?<CheckCircle2 size={16} className="text-primary"/>:<AlertTriangle size={16} className="text-amber-500"/>}</div><p className="mt-1 text-sm text-muted-foreground">{connected?data.email||"Conta autorizada":data?.platform_ready?"A plataforma está pronta. Autorize a conta desta empresa.":"As credenciais OAuth da plataforma ainda precisam ser cadastradas em Integrações."}</p>{connected&&<p className="mt-2 text-xs text-muted-foreground">Refresh token: {data.refresh_token_configured?"configurado":"não recebido"} · validade do access token: {data.expires_at?new Date(data.expires_at).toLocaleString("pt-BR"):"—"}</p>}</div></div>
    <div className="flex gap-2">{connected?<button onClick={disconnect} disabled={working} className="inline-flex items-center gap-2 rounded-md border border-destructive/30 px-4 py-2 text-sm font-semibold text-destructive"><Link2Off size={14}/>Desconectar</button>:<button onClick={connect} disabled={working||!data?.platform_ready} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{working?"Abrindo Google...":"Conectar minha Conta Google"}</button>}</div>
   </div>
  </section>
  <section className="rounded-xl border border-border bg-card p-5 space-y-4">
   <div><h2 className="font-display font-semibold">Análise Google integrada</h2><p className="mt-1 text-xs text-muted-foreground">Dados reais dos últimos 29 dias completos. A atualização consulta as APIs Google diretamente; resultados são isolados por empresa.</p></div>
   <div className="grid gap-3 md:grid-cols-3">
    <label className="text-xs">Propriedade Search Console<input className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm" placeholder="sc-domain:exemplo.com.br" value={ids.gsc_property} onChange={e=>setIds(x=>({...x,gsc_property:e.target.value}))}/></label>
    <label className="text-xs">ID da propriedade GA4<input className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm" placeholder="123456789" value={ids.ga4_property} onChange={e=>setIds(x=>({...x,ga4_property:e.target.value}))}/></label>
    <label className="text-xs">ID do cliente Google Ads<input className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm" placeholder="123-456-7890" value={ids.ads_customer_id} onChange={e=>setIds(x=>({...x,ads_customer_id:e.target.value}))}/></label>
   </div>
   <button type="button" onClick={sync} disabled={!connected||syncing} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{syncing?"Consultando Google...":"Sincronizar agora"}</button>
   {insights&&<div className="space-y-3">
    <p className="text-xs text-muted-foreground">Última consulta: {insights.synced_at?new Date(insights.synced_at).toLocaleString("pt-BR"):"—"} {insights.message||""}</p>
    <div className="grid gap-3 md:grid-cols-3">{[["Search Console",insights.sources?.search_console,[["Cliques","clicks"],["Impressões","impressions"]]],["Analytics 4",insights.sources?.analytics,[["Sessões","sessions"],["Visualizações","views"],["Conversões","conversions"]]],["Google Ads",insights.sources?.ads,[["Cliques","clicks"],["Impressões","impressions"],["Investimento (moeda da conta)","cost"],["Conversões","conversions"]]]].map(([label,source,metrics])=><div key={label} className="rounded-lg border border-border p-4"><p className="font-semibold">{label}</p><p className="my-2 text-xs text-muted-foreground">{source?.status==="ok"?"Dados recebidos":source?.message||"Não configurado"}</p>{source?.status==="ok"&&metrics.map(([name,key])=><div key={key} className="flex justify-between gap-2 py-1 text-xs"><span>{name}</span><strong>{Number(source[key]||0).toLocaleString("pt-BR",{maximumFractionDigits:2})}</strong></div>)}</div>)}</div>
   </div>}
  </section>
  <div className="grid gap-4 md:grid-cols-3">
   <div className="rounded-xl border border-border bg-card p-5"><BarChart3 size={18} className="text-primary"/><h3 className="mt-3 font-semibold">Google Ads</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Contas, campanhas, investimento, cliques, conversões, CPC, CPL e ROAS.</p></div>
   <div className="rounded-xl border border-border bg-card p-5"><LineChart size={18} className="text-primary"/><h3 className="mt-3 font-semibold">Google Analytics 4</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Propriedades e métricas de aquisição e conversão vinculadas aos clientes.</p></div>
   <div className="rounded-xl border border-border bg-card p-5"><Search size={18} className="text-primary"/><h3 className="mt-3 font-semibold">Search Console</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Propriedades, indexação e dados usados pelo módulo SEO.</p></div>
  </div>
  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-primary"><ShieldCheck size={14}/>OAuth por tenant</div><p className="mt-2">Tokens são salvos no Vault do backend. O navegador recebe apenas o estado da conexão e metadados seguros.</p></div>
 </div>;
}