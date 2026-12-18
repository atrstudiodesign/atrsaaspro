import {useState} from "react";
import {AgencyLessonPlayer} from "./AgencyLessonPlayer";
import {Field,inputCls} from "@/components/ui-kit";
import {COURSES, CREATIVE_MIN, DIMENSIONS, compareCreative, courseCSV, courseHandout, recordingScript} from "./model.mjs";

const fields={channel:"Canal",objective:"Objetivo",audience:"Público",placement:"Posicionamento",event:"Evento atribuído",from:"Início",to:"Fim",...DIMENSIONS,views:"Impressões",conversions:"Eventos"};
const messages={missing:"Preencha contexto, período e características das duas peças.",incomparable:"Compare o mesmo canal, objetivo, público, posicionamento, evento e período.",multiple:"Altere apenas um fator criativo para isolar o próximo teste.",invalid:"Use contagens inteiras não negativas. Eventos não podem superar impressões.",insufficient:`Sem volume: cada peça precisa de ao menos ${CREATIVE_MIN.views} impressões e ${CREATIVE_MIN.conversions} eventos.`};
function download(content,type,filename){
 const url=URL.createObjectURL(new Blob([content],{type}));
 const a=document.createElement("a"); a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function AgencyAcademy({premium=false,visible=true}){
 const hasVideos=premium&&process.env.REACT_APP_AGENCY_ACADEMY_VIDEO==="true";
 const [a,setA]=useState({}),[b,setB]=useState({});
 const result=compareCreative(a,b);
 return <section id="academia-atr" className="space-y-5 rounded-xl border border-border bg-card p-4 sm:p-6" aria-labelledby="agency-academy-title">
  <header><h2 id="agency-academy-title" className="text-xl font-bold">Academia ATR</h2><p className="text-sm text-muted-foreground">Guias em texto, listas de verificação e modelos CSV. {hasVideos?"Microaulas em vídeo disponíveis no piloto.":"Vídeos ainda não liberados."}</p></header>
  <div className="grid gap-3 lg:grid-cols-3">{COURSES.map(course=><article id={`academia-${course.id}`} className="space-y-2 rounded-lg border border-border p-3" key={course.id}>
    <h3 className="font-semibold">{course.title}</h3><p className="text-sm">{course.lesson}</p>
    {hasVideos&&visible&&<AgencyLessonPlayer lesson={course.id} title={course.title}/>}
    <ul className="list-disc space-y-1 pl-5 text-sm">{course.steps.map(s=><li key={s}>{s}</li>)}</ul>
    <button type="button" className="rounded-md border border-border px-3 py-2 text-sm" onClick={()=>download(courseCSV(course),"text/csv;charset=utf-8",`atr-${course.id}.csv`)}>Baixar modelo de {course.title}</button>
    <button type="button" className="block rounded-md border border-border px-3 py-2 text-sm" onClick={()=>download(courseHandout(course),"text/html;charset=utf-8",`atr-${course.id}-guia.html`)}>Baixar guia para imprimir</button>
    <p className="text-xs text-muted-foreground">Abra o guia no navegador e use Imprimir → Salvar como PDF.</p>
    <details><summary className="text-sm">Roteiro de estudo</summary><ol className="list-decimal space-y-2 pl-4 text-sm">{recordingScript(course).map(([time,title,voice])=><li key={time}><strong>{time} · {title}</strong><br/>{voice}</li>)}</ol></details>
  </article>)}</div>
  <div className="space-y-3 border-t border-border pt-4"><h3 className="font-semibold">Comparar criativos</h3>
    <p className="text-sm text-muted-foreground">Dados manuais, sem envio ou publicação. Use a mesma janela de atribuição, a mesma oferta e um público dividido sem sobreposição. Conte no máximo um evento por impressão para esta análise.</p>
    <div className="grid gap-4 md:grid-cols-2">{[[a,setA,"A"],[b,setB,"B"]].map(([data,setData,label])=><fieldset key={label} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-2"><legend>Peça {label}</legend>
      {Object.entries(fields).map(([key,title])=><Field key={key} label={title}><input aria-label={`${title} da peça ${label}`} className={inputCls} type={["from","to"].includes(key)?"date":["views","conversions"].includes(key)?"number":"text"} min={["views","conversions"].includes(key)?0:undefined} value={data[key]??""} onChange={e=>setData({...data,[key]:e.target.value})}/></Field>)}
    </fieldset>)}</div>
    <div aria-live="polite" className="rounded-lg border border-border p-3 text-sm">{result.status!=="compared"?messages[result.status]:<>
     <p>Eventos por impressão: {result.stats.map((s,i)=>`${i?"B":"A"}: ${(100*s.rate).toLocaleString("pt-BR",{maximumFractionDigits:2})}%`).join(" · ")}</p>
     <p>{result.lead?`Sinal a favor da peça ${result.lead} (${DIMENSIONS[result.dimension].toLowerCase()}). Repita o teste com nova amostra antes de escalar.`:"Diferença inconclusiva. Amplie a amostra sem mudar outras condições."}</p>
     <p className="text-muted-foreground">Indicador exploratório, não demonstra causalidade nem prevê desempenho futuro.</p>
    </>}</div>
  </div>
 </section>;
}
