import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { useEffect, useState } from "react";
import { Activity, ChartNoAxesCombined, ClipboardList, FileDiff, Globe2, Settings, ShieldAlert } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { http, requestError } from "@/lib/api";
import { inputCls } from "@/components/ui-kit";

const tabs = [
  ["summary","Visão do site",Activity],["pages","Páginas e mudanças",FileDiff],
  ["health","Saúde técnica",ShieldAlert],["impact","Impacto SEO",ChartNoAxesCombined],
  ["competitors","Concorrentes",Globe2],["reports","Relatórios e tarefas",ClipboardList],
  ["settings","Configurações",Settings],
];
const statusLabels = { measuring:"Medindo", increase:"Melhora provável", decrease:"Piora provável",
  unclear:"Sem diferença clara", insufficient:"Dados insuficientes",
  complete:"Completa", partial:"Parcial", failed:"Falhou", running:"Em execução" };
const button="rounded-lg border border-border px-3 py-2 text-sm font-semibold transition-colors hover:border-primary focus-visible:outline-primary disabled:opacity-50";
const card="rounded-lg border border-border bg-background p-4";
const formatDate=value=>value?new Date(value).toLocaleString("pt-BR"):"Sem registro";
const numeric=value=>Number(value).toLocaleString("pt-BR");
const arrayFromLines=value=>value.split("\n").map(line=>line.trim()).filter(Boolean);
const snapshotFields={title:"Título",status:"HTTP",destination:"URL final",canonical:"Canonical",noindex:"Noindex",
  blocked:"Bloqueio pelo robots.txt",text:"Texto",images:"Imagens",links:"Links",structured:"Dados estruturados"};
const empty="Nenhuma evidência neste recorte. Execute uma coleta para iniciar o histórico.";

function describe(value){
  if(Array.isArray(value))return value.length?value.join("\n"):"—";
  if(typeof value==="boolean")return value?"Sim":"Não";
  if(value&&typeof value==="object")return `${value.words} palavras · ${value.excerpt||"—"}\nAssinatura: ${value.hash}`;
  return value?.toString()||"—";
}
function Evidence({row,onTask}){
  return <section className="space-y-2">
    <p className="break-all text-sm font-semibold">{row.url}</p>
    <p className="my-2 text-xs text-muted-foreground">Observada em {formatDate(row.observed_at)}{row.previous_at&&` · Versão anterior de ${formatDate(row.previous_at)}`}</p>
    {Object.entries(row.snapshot).filter(([key,value])=>!row.previous||JSON.stringify(row.previous[key])!==JSON.stringify(value)).map(([key,value])=>
      <div key={key} className="mb-2 grid gap-2 text-xs sm:grid-cols-2">
        {row.previous&&<div className="min-w-0 rounded border border-border p-2"><strong>{snapshotFields[key]||key} antes</strong><p className="max-h-32 overflow-auto whitespace-pre-wrap break-all">{describe(row.previous[key])}</p></div>}
        <div className="min-w-0 rounded border border-border p-2"><strong>{snapshotFields[key]||key} observado</strong><p className="max-h-32 overflow-auto whitespace-pre-wrap break-all">{describe(value)}</p></div>
      </div>)}
    {row.alerts.length>0&&<p className="mb-2 text-xs text-amber-500">{row.alerts.join(" · ")}</p>}
    {onTask&&<button type="button" className={button} onClick={()=>onTask(row)}>Criar tarefa</button>}
  </section>;
}

export default function SeoMonitor({site,onClose}){
  const [view,setView]=useState("summary"),[channel,setChannel]=useState("web"),[data,setData]=useState(null);
  const [pending,setPending]=useState(""),[error,setError]=useState(""),[query,setQuery]=useState(""),[day,setDay]=useState("");
  const [config,setConfig]=useState({pages:"",competitors:"",emails:"",scheduled:false}),[revision,setRevision]=useState(0),[task,setTask]=useState(null);
  const [evidence,setEvidence]=useState(null);
  const path=`/growth/seo-sites/${site.id}/monitor`;
  useEffect(()=>{
    const controller=new AbortController();
    http.get(path,{signal:controller.signal}).then(({data:result})=>{
      setData(result);
      setConfig({pages:result.config.pages.join("\n"),competitors:result.config.competitors.join("\n"),emails:result.config.emails.join("\n"),scheduled:result.config.scheduled});
      setError("");
    }).catch(error=>{if(!controller.signal.aborted)setError(requestError(error,"Monitoramento indisponível."));});
    return ()=>controller.abort();
  },[path,revision]);
  async function execute(key,send){
    if(pending)return;
    setPending(key);
    try{
      const {data:result}=await send();
      if(result.ok===false||result.status==="partial"||result.status==="failed")toast.warning(result.message||"Coleta com pendências. Consulte a execução na Visão do site.");
      else toast.success(key==="collect"?`${result.collected} URL(s) observadas.`:"Operação concluída.");
      setRevision(value=>value+1);
      if(key==="task")setTask(null);
    }catch(error){toast.error(requestError(error,"Operação indisponível."));}
    finally{setPending("");}
  }
  function registerTask(row){
    setTask({observation_id:row.id,title:(row.alerts[0]||"Revisar mudança SEO").slice(0,180),responsible:""});
  }
  const current=data?.channels[channel];
  const daily=current?.daily||[];
  const currentAlerts=data?.recent.filter(row=>row.source==="site"&&row.alerts.length)||[];
  const siteChanges=data?.changes.filter(row=>row.source==="site")||[];
  const marked=[...new Set(siteChanges.map(row=>row.observed_at.slice(0,10)))].filter(value=>daily.some(point=>point.date===value));
  const totals=daily.reduce((result,point)=>({clicks:result.clicks+point.clicks,impressions:result.impressions+point.impressions,
    weighted:result.weighted+point.impressions*point.position}),{clicks:0,impressions:0,weighted:0});
  function report(){
    const since=Date.now()-7*86400000;
    const evidence=siteChanges.filter(row=>Date.parse(row.observed_at)>=since);
    const lines=[`SEO · ${site.name}`,site.domain,`Gerado em ${formatDate(new Date())}`,"",
      "Mudanças registradas nos últimos sete dias",...evidence.map(row=>`${row.url} · ${row.fields.join(", ")}`),"",
      "Alertas na última evidência por URL",...currentAlerts.map(row=>`${row.url} · ${row.alerts.join(", ")}`),"",
      "Tarefas",...data.tasks.map(item=>`${item.done?"Concluída":"Aberta"} · ${item.title} · ${item.responsible||"Sem responsável"}`)];
    const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="relatorio-seo.txt";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const evidenceList=(rows,allowTask=true)=>rows.length?<ul className="space-y-2">{rows.map(row=><li key={row.id} className={card}>
    <button type="button" aria-haspopup="dialog" className="w-full break-all text-left text-sm font-semibold hover:underline" onClick={()=>setEvidence({row,allowTask})}>
      {row.url} · {row.fields?.join(", ")||`HTTP ${row.snapshot.status??"—"}`}
    </button>
  </li>)}</ul>:<p className="text-sm text-muted-foreground">{empty}</p>;

  return <>
  <ActionDialog wide title="Central de monitoramento SEO" description={site.name} onDismiss={onClose} busy={!!pending}>
  <section className="space-y-4" aria-label="Monitoramento do site">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-xl font-bold">{site.name}</h2><p className="break-all text-sm text-muted-foreground">{site.domain}</p></div>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!!pending||site.status!=="active"} onClick={()=>execute("collect",()=>http.post(path+"/collect",{},{timeout:120000}))}>{pending==="collect"?"Coletando…":"Coletar páginas"}</button>
        <button className={button} disabled={!!pending||site.status!=="active"} onClick={()=>execute("search",()=>http.post(path+"/search",{},{timeout:60000}))}>{pending==="search"?"Sincronizando…":"Sincronizar Pesquisa e Imagens"}</button>
      </div>
    </header>
    <nav className="flex flex-wrap gap-2" aria-label="Seções do monitoramento">
      {tabs.map(([id,label,Icon])=><button key={id} type="button" aria-current={view===id?"page":undefined}
        className={`${button} inline-flex items-center gap-2 ${view===id?"border-primary bg-primary/10 text-primary":""}`}
        onClick={()=>{setView(id);setDay("");}}><Icon size={15} aria-hidden="true"/>{label}</button>)}
    </nav>
    {error&&<p role="alert" className="text-sm text-destructive">{error} <button className={button} onClick={()=>setRevision(value=>value+1)}>Tentar novamente</button></p>}
    {!data&&!error&&<p role="status">Carregando monitoramento…</p>}
    {data&&<div key={view} className="space-y-4">
      {data.history_limited&&<p className="text-xs text-amber-500">Histórico exibido limitado às 240 observações mais recentes.</p>}
      {["summary","impact"].includes(view)&&<label className="flex flex-wrap items-center gap-2 text-sm">Canal
        <select className={inputCls+" max-w-52"} value={channel} onChange={event=>setChannel(event.target.value)}>
          <option value="web">Pesquisa Google</option><option value="image">Google Imagens</option>
        </select>
        <span className="text-xs text-muted-foreground">{data.collected_at?`Última sincronização ${formatDate(data.collected_at)}`:"Search Console sem sincronização"}</span>
      </label>}
      {view==="summary"&&<>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{[
          ["Cliques",daily.length?numeric(totals.clicks):"—"],["Impressões",daily.length?numeric(totals.impressions):"—"],
          ["CTR",totals.impressions?`${(100*totals.clicks/totals.impressions).toFixed(2)}%`:"—"],
          ["Posição média",totals.impressions?(totals.weighted/totals.impressions).toFixed(1):"—"],
        ].map(([label,value])=><div className={card} key={label}><p className="text-xs text-muted-foreground">{label}</p><strong className="text-xl">{value}</strong></div>)}</div>
        {daily.length?<section className={card}>
          <h3 className="font-semibold">Cliques por dia</h3>
          <div className="h-56 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={daily}>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 4"/><XAxis dataKey="date" minTickGap={22} tick={{fontSize:10}}/><YAxis allowDecimals={false} width={42} tick={{fontSize:10}}/>
            <Tooltip contentStyle={{background:"hsl(var(--card))",color:"hsl(var(--foreground))"}}/><Line name="Cliques" type="monotone" dataKey="clicks" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} isAnimationActive={false}/>
            {marked.map(value=><ReferenceLine key={value} x={value} stroke="#eab308" strokeDasharray="4 2"/>)}
          </LineChart></ResponsiveContainer></div>
          <div className="flex flex-wrap gap-2">{marked.map(value=><button key={value} className={button} onClick={()=>{setDay(value);setView("pages");}}>Ver mudanças de {value}</button>)}</div>
        </section>:<p className="text-sm text-muted-foreground">{current?.message||"Sem série diária para este canal."}</p>}
        <div className={card}><h3 className="font-semibold">Últimas execuções</h3>
          {data.runs.length?data.runs.map(run=><div className="border-b border-border py-2 text-sm" key={run.created_at}>
            {formatDate(run.created_at)} · {statusLabels[run.status]}
            {run.errors.length>0&&<details><summary>Ocorrências da coleta</summary>{run.errors.map(message=><p key={message} className="break-all text-xs">{message}</p>)}</details>}
          </div>):<p className="text-sm text-muted-foreground">Nenhuma coleta registrada.</p>}
        </div>
      </>}
      {view==="pages"&&<>
        <input type="search" aria-label="Buscar URL" className={inputCls} placeholder="Buscar URL" value={query} onChange={event=>setQuery(event.target.value)}/>
        {day&&<button className={button} onClick={()=>setDay("")}>Limpar filtro de {day}</button>}
        <h3 className="font-semibold">Mudanças observadas</h3>
        {evidenceList(siteChanges.filter(row=>row.url.includes(query)&&(!day||row.observed_at.startsWith(day))))}
        {!day&&<><h3 className="font-semibold">Última observação por página</h3>{evidenceList(data.recent.filter(row=>row.source==="site"&&row.url.includes(query)))}</>}
      </>}
      {view==="health"&&<><h3 className="font-semibold">Alertas técnicos na coleta mais recente por página</h3>{currentAlerts.length?evidenceList(currentAlerts):<p className="text-sm text-muted-foreground">{data.recent.some(row=>row.source==="site")?"Nenhum alerta nas URLs observadas.":"Ainda não há páginas coletadas."}</p>}</>}
      {view==="impact"&&<><p className="text-sm text-muted-foreground">28 dias antes e 14 dias depois da mudança, com pelo menos três páginas comparáveis. A faixa representa uma estimativa.</p>
        {current.assessments.length?current.assessments.map(row=><article className={card} key={row.id}>
          <strong>{statusLabels[row.status]}</strong><p className="break-all text-sm">{row.url} · {formatDate(row.observed_at)}</p>
          {row.reason&&<p className="text-sm text-muted-foreground">{row.reason}</p>}
          {row.period&&<p className="text-xs text-muted-foreground">{row.period.beforeStart} a {row.period.beforeEnd} × {row.period.afterStart} a {row.period.afterEnd}</p>}
          {row.expected!==undefined&&<p className="text-sm">{row.observed} cliques observados · {row.expected} esperados · faixa {row.lower}–{row.upper} · {row.controls} controles</p>}
        </article>):<p className="text-sm text-muted-foreground">Nenhuma mudança elegível registrada.</p>}
      </>}
      {view==="competitors"&&<>
        {[["site","Seu site"],...data.config.competitors.map(url=>[url,url])].map(([source,label])=>{
          const rows=data.changes.filter(row=>row.source===source);
          const updated=new Set(rows.filter(row=>Date.parse(row.observed_at)>=Date.now()-7*86400000).map(row=>row.url)).size;
          return <article key={source} className={card}><h3 className="break-all font-semibold">{label}</h3><p className="mb-2 text-sm">{updated} URLs com alteração detectada nos últimos sete dias</p>{evidenceList(rows,false)}</article>;
        })}
      </>}
      {view==="reports"&&<>
        <button className={button} onClick={report}>Baixar resumo dos últimos sete dias</button>
        {data.tasks.map(item=><div className={card+" flex flex-wrap items-center justify-between gap-2"} key={item.id}>
          <p className="text-sm">{item.title} · {item.responsible||"Sem responsável"} · {item.done?"Concluída":"Aberta"}</p>
          <button disabled={!!pending} className={button} onClick={()=>execute("update-task",()=>http.put(path+"/task",{id:item.id,done:!item.done}))}>{item.done?"Reabrir":"Concluir"}</button>
        </div>)}
      </>}
      {view==="settings"&&<form className={card+" space-y-3"} onSubmit={event=>{
        event.preventDefault();execute("settings",()=>http.put(path,{...config,pages:arrayFromLines(config.pages),competitors:arrayFromLines(config.competitors),emails:arrayFromLines(config.emails)}));
      }}>
        <label className="block text-sm">URLs prioritárias (até oito, uma por linha)<textarea rows={4} className={inputCls} value={config.pages} onChange={event=>setConfig({...config,pages:event.target.value})}/></label>
        <label className="block text-sm">Domínios concorrentes (até três, um por linha)<textarea rows={3} className={inputCls} value={config.competitors} onChange={event=>setConfig({...config,competitors:event.target.value})}/></label>
        <label className="block text-sm">Destinatários de alertas e resumo semanal (um por linha)<textarea rows={3} className={inputCls} value={config.emails} onChange={event=>setConfig({...config,emails:event.target.value})}/></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={config.scheduled} onChange={event=>setConfig({...config,scheduled:event.target.checked})}/>Incluir no agendamento de coleta</label>
        <p className="text-xs text-muted-foreground">As execuções automáticas dependem do executor configurado no ambiente.</p>
        <button className={button} disabled={!!pending} type="submit">Salvar configuração</button>
      </form>}
    </div>}
  </section>
  </ActionDialog>
  {evidence&&<ActionDialog wide title="Evidência da página" onDismiss={()=>setEvidence(null)} busy={pending==="task"}>
    <Evidence row={evidence.row} onTask={evidence.allowTask?registerTask:null}/>
  </ActionDialog>}
  {task&&<ActionDialog title="Criar tarefa de SEO" onDismiss={()=>setTask(null)} busy={pending==="task"}><form className={card+" space-y-2"} onSubmit={event=>{event.preventDefault();execute("task",()=>http.post(path+"/task",task));}}>
          <label className="block text-sm">Título da tarefa<input required maxLength={180} className={inputCls} value={task.title} onChange={event=>setTask({...task,title:event.target.value})}/></label>
          <label className="block text-sm">Responsável<input maxLength={120} className={inputCls} value={task.responsible} onChange={event=>setTask({...task,responsible:event.target.value})}/></label>
          <button disabled={!!pending} className={button} type="submit">{pending==="task"?"Salvando tarefa…":"Salvar tarefa"}</button>
        </form></ActionDialog>}
  </>;
}
