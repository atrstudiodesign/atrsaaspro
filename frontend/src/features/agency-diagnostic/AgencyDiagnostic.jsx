import {useEffect,useState} from "react";
import {useAuth} from "@/context/AuthContext";
import {DiagnosticAi} from "@/features/agency-diagnostic-ai/DiagnosticAi";
import {FUNCTIONS_BASE} from "@/lib/runtimeConfig";
import {PILLARS,LEVELS,VERSION,questionId,assess,radarPoints,compareAssessments} from "./model.mjs";

const full=PILLARS.map(p=>({...p,score:100}));
const formatter=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"});

function Radar({metrics}){
 return <div className="mx-auto w-full max-w-[260px]"><svg viewBox="0 0 170 170" role="img" aria-label="Radar dos seis pilares; valores listados abaixo" className="text-primary">
  {[.25,.5,.75,1].map(n=><polygon key={n} points={radarPoints(full,62*n)} fill="none" stroke="currentColor" strokeOpacity=".35"/>)}
  {radarPoints(full).split(" ").map((p,i)=>{const [x,y]=p.split(",");return <line key={i} x1="85" y1="85" x2={x} y2={y} stroke="currentColor" strokeOpacity=".35"/>})}
  <polygon points={radarPoints(metrics)} fill="currentColor" fillOpacity=".25" stroke="currentColor" strokeWidth="2"/>
 </svg></div>;
}

const historyEnabled=process.env.REACT_APP_AGENCY_DIAGNOSTIC_HISTORY==="true";
const pilotTenant=process.env.REACT_APP_AGENCY_PREMIUM_TENANT_ID;
function snapshot(record){
 const date=Date.parse(record?.created_at);
 if(record?.questionnaire_version!==VERSION||!Number.isFinite(date)||!Array.isArray(record.scores)||record.scores.length!==6||
    record.scores.some(x=>!Number.isInteger(x)||x<0||x>100))return null;
 const metrics=PILLARS.map((p,i)=>({id:p.id,label:p.label,score:record.scores[i],action:p.action}));
 return {id:record.id,version:VERSION,createdAt:date,metrics,
   priorities:metrics.filter(x=>x.score<100).sort((a,b)=>a.score-b.score).slice(0,3)};
}
async function historyRequest(tid,token,signal,body){
 const endpoint=FUNCTIONS_BASE+"/agency-diagnostic-history?tenant="+encodeURIComponent(tid);
 const response=await fetch(endpoint,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},signal,body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw new Error("Histórico indisponível.");
 return response.json();
}
export function AgencyDiagnostic({scopeKey,academyLink,visible=false}){
 if(typeof scopeKey!=="string"||!scopeKey.trim())return null;
 return <Diagnostic key={scopeKey} academyLink={academyLink} visible={visible}/>;
}

function Diagnostic({academyLink,visible}){
 const [answers,setAnswers]=useState({});
 const [history,setHistory]=useState([]);
 const {user,accessToken}=useAuth();
 const tenantId=user?.tenant_id;
 const durable=historyEnabled&&!!pilotTenant&&tenantId===pilotTenant;
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 useEffect(()=>{
  if(!durable||!visible||!tenantId||!accessToken)return;
  const controller=new AbortController();
  historyRequest(tenantId,accessToken,controller.signal)
   .then(({records})=>{if(!controller.signal.aborted)setHistory(prev=>[...new Map([...prev,...records.map(snapshot).filter(Boolean)].map(x=>[x.id,x])).values()].sort((a,b)=>b.createdAt-a.createdAt).slice(0,12));})
   .catch(()=>{if(!controller.signal.aborted)setStatus("Não foi possível carregar o histórico.");});
  return ()=>controller.abort();
 },[durable,visible,tenantId,accessToken]);
 const result=assess(answers);
 const latest=history[0];
 const delta=compareAssessments(latest,history[1]);
 async function save(e){
  e.preventDefault();
  if(!result||busy)return;
  if(durable){
   if(!tenantId||!accessToken){setStatus("Sessão necessária para salvar.");return;}
   setBusy(true);setStatus("");
   try{
    const scores=PILLARS.flatMap(p=>p.items.map((_,i)=>answers[questionId(p.id,i)]));
    const {record}=await historyRequest(tenantId,accessToken,undefined,{version:VERSION,answers:scores});
    const entry=snapshot(record);
    if(!entry)throw new Error("Resposta inválida.");
    setHistory(previous=>[entry,...previous.filter(item=>item.id!==entry.id)].slice(0,12));
    setAnswers({});setStatus("Avaliação registrada.");
   }catch{setStatus("Falha ao registrar a avaliação. As respostas foram mantidas.");}
   finally{setBusy(false);}
  }else{
   setHistory(previous=>[{...result,createdAt:Date.now()},...previous].slice(0,12));
   setAnswers({});
  }
 }
 return <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6" aria-labelledby="agency-diagnostic-title">
  <header><h2 id="agency-diagnostic-title" className="text-xl font-bold">Diagnóstico da agência</h2>
  <p className="text-sm text-muted-foreground">30 perguntas em 6 pilares. {durable?"O histórico fica disponível à equipe autorizada desta empresa.":"O histórico fica nesta tela durante o piloto, sem envio ao servidor."} Questionário v{VERSION}.</p></header>
  <form onSubmit={save} className="space-y-4">
   <div className="grid gap-4 lg:grid-cols-2">{PILLARS.map(p=><fieldset key={p.id} className="space-y-3 rounded-lg border border-border p-3">
    <legend className="px-1 font-semibold">{p.label}</legend>
    {p.items.map((q,i)=>{const id=questionId(p.id,i);return <label key={id} className="block space-y-1 text-sm">
     <span>{q}</span>
     <select className="w-full rounded-md border border-border bg-background p-2" value={answers[id]??""} onChange={e=>{const raw=e.target.value;setAnswers(prev=>({...prev,[id]:raw===""?undefined:Number(raw)}))}}>
      <option value="">Selecione uma resposta</option>{LEVELS.map((label,j)=><option key={j} value={j}>{j} · {label}</option>)}
     </select>
    </label>})}
   </fieldset>)}</div>
   <p role="status" className="text-sm text-muted-foreground">{Object.values(answers).filter(Number.isInteger).length} de 30 respondidas</p>
   <button disabled={!result||busy} className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50">Concluir avaliação</button>
   {status&&<p role="status">{status}</p>}
  </form>
  {latest&&<div className="space-y-4 border-t border-border pt-4">
   <h3 className="font-semibold">Resultado e prioridades</h3>
   <Radar metrics={latest.metrics}/>
   <ul className="grid gap-2 sm:grid-cols-2">{latest.metrics.map(m=>{const change=delta?.find(d=>d.id===m.id)?.delta;return <li key={m.id} className="rounded-md border border-border p-2 text-sm">{m.label}: <strong>{m.score}/100</strong>{Number.isFinite(change)&&<span> · {change>0?"+":""}{change} pts na última comparação</span>}</li>})}</ul>
   {latest.priorities.length?<ol className="list-decimal space-y-1 pl-5 text-sm">{latest.priorities.map(m=><li key={m.id}><strong>{m.label}:</strong> {m.action}{academyLink?.(m.label)}</li>)}</ol>:<p className="text-sm">Todos os pilares estão na pontuação máxima declarada. Revise a avaliação quando o processo mudar.</p>}
   {durable&&latest.id&&latest.priorities.length>0&&<DiagnosticAi assessmentId={latest.id}/>}
   <details><summary className="cursor-pointer font-semibold">{durable?"Histórico da empresa":"Histórico nesta tela"} ({history.length})</summary>
    <ul className="mt-2 space-y-2">{history.map((record,i)=><li key={record.createdAt+"-"+i} className="rounded-md border border-border p-2 text-sm"><strong>{formatter.format(record.createdAt)} · v{record.version}</strong><p>{record.metrics.map(m=>m.label+" "+m.score+"/100").join(" · ")}</p></li>)}</ul>
   </details>
  </div>}
 </section>;
}
