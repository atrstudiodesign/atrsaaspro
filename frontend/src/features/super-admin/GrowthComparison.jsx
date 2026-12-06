import { useMemo, useState } from "react";
import { Clipboard, Download } from "lucide-react";
import { comparisonCsv, sourceSections } from "./growth-plan.mjs";

const areas={br:"Brasil",ao:"Angola",pt:"Lisboa",ig:"Instagram"};
const figureNumber=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2});
const fmt=(value,unit)=>figureNumber.format(value)+(unit==="%"?"%":"");
function MetricChart({chart,buttonClass,saveFile}){
  const axis=Math.max(1,...chart.rows.map(row=>row.value??row.max));
  return <figure className="min-w-0 rounded-xl border border-border bg-card p-4">
    <figcaption className="mb-3">
      <h3 className="font-semibold">{chart.title}</h3><p className="text-xs text-muted-foreground">{chart.unit} · escala de 0 a {fmt(axis,chart.unit)}</p>
    </figcaption>
    <ul className="grid gap-3">
      {chart.rows.map((row,index)=>{
        const scalar=row.value!=null;
        const low=scalar?0:row.min;
        const high=scalar?row.value:row.max;
        const point=!scalar&&low===high;
        return <li className="grid gap-1" key={index}>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span>{row.label}{row.highlight&&<small className="ml-2 rounded border border-primary/40 px-1 text-xs">{row.highlight}</small>}</span>
            <strong className="tabular-nums">{scalar||point?fmt(high,chart.unit):`${fmt(low,chart.unit)} a ${fmt(high,chart.unit)}`}</strong>
          </div>
          <div className="relative h-2.5 rounded bg-secondary" aria-hidden="true">
            {point
              ? <span className="absolute top-0 h-2.5 w-2.5 rounded-full bg-primary" style={{left:`clamp(0px, ${100*high/axis}%, calc(100% - 10px))`}}/>
              : <span className={`absolute top-0 h-full rounded ${row.highlight?"bg-primary":"bg-slate-500 dark:bg-slate-400"}`} style={{left:(100*low/axis)+"%",width:(100*(high-low)/axis)+"%"}}/>}
          </div>
        </li>;
      })}
    </ul>
    {typeof chart.note==="string"&&chart.note&&<p className="my-3 text-xs leading-relaxed text-muted-foreground">{chart.note}</p>}
    <button className={buttonClass} type="button" aria-label={"Baixar CSV: "+chart.title} onClick={()=>saveFile(`${chart.id}.csv`,"\uFEFF"+comparisonCsv(chart),"text/csv;charset=utf-8")}><Download size={15} aria-hidden="true"/> Baixar CSV</button>
  </figure>;
}

export function GrowthComparison({data,buttonClass,saveFile}){
  const [area,setArea]=useState("br"),[feedback,setFeedback]=useState("");
  const charts=data.charts.filter(item=>item.region===area), decisions=data.decisions.filter(item=>item.region===area);
  const copy=async()=>{
    try {await navigator.clipboard.writeText(decisions.map(({rank,title,action})=>`${rank}. ${title}: ${action}`).join("\n"));setFeedback("Ações copiadas.");}
    catch {setFeedback("Você pode selecionar e copiar o texto dos cartões.");}
  };
  return <section className="grid gap-4" aria-label="Comparativo das pesquisas">
    <p className="text-sm text-muted-foreground">{data.sourceNote}</p>
    <div role="group" aria-label="Mercado no comparativo" className="flex flex-wrap gap-2">
      {Object.entries(areas).map(([id,label])=><button key={id} type="button" className={buttonClass+(id===area?" border-primary text-primary":"")} aria-pressed={id===area} onClick={()=>{setFeedback("");setArea(id);}}>{label}</button>)}
    </div>
    {charts.length===0&&<p role="status">Nenhum gráfico disponível neste recorte.</p>}
    <div className="grid gap-3 xl:grid-cols-2">{charts.map(chart=><MetricChart chart={chart} buttonClass={buttonClass} saveFile={saveFile} key={chart.id}/>)}</div>
    {decisions.length>0&&<section className="grid gap-3" aria-label="Decisões sugeridas">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">O que fazer agora</h3>
        <button className={buttonClass} type="button" onClick={copy}><Clipboard size={15} aria-hidden="true"/> Copiar ações do recorte</button>
      </div>
      <p className="text-sm" role="status">{feedback}</p>
      {decisions.map(row=><article key={row.rank} className="rounded-lg border border-border bg-card p-4">
        <h4 className="font-semibold">{row.rank}. {row.title}</h4>
        <dl className="mt-2 grid gap-2 text-sm">
          {[["O que os dois mostram",row.agreement],["Cuidado ao comparar",row.difference],["Próximo passo sugerido",row.action]].map(([label,value])=><div key={label}><dt className="font-medium">{label}</dt><dd className="text-muted-foreground">{value}</dd></div>)}
        </dl>
      </article>)}
    </section>}
  </section>;
}

function DocumentSection({lines}){
  const groups=[];
  let rows=[];
  const flush=()=>{if(rows.length){groups.push({rows});rows=[];}};
  lines.forEach(line=>{
    if(/^\s*\|.*\|\s*$/.test(line)) rows.push(line.trim().slice(1,-1).split("|").map(cell=>cell.trim()));
    else {flush();if(line.trim())groups.push({line});}
  });
  flush();
  return <div className="grid gap-2 break-words px-3 pb-3 text-sm">{groups.map((group,i)=>{
    if(!group.rows)return <p key={i} className="whitespace-pre-wrap">{group.line.replace(/\*\*/g,"")}</p>;
    const [head,...body]=group.rows;
    return <div key={i} className="overflow-x-auto rounded border border-border" tabIndex={0} aria-label="Tabela do documento">
      <table className="w-full min-w-[400px] text-left text-xs"><thead className="bg-secondary"><tr>{head.map((cell,j)=><th key={j} scope="col" className="p-2">{cell.replace(/\*\*/g,"")}</th>)}</tr></thead>
        <tbody>{body.filter(row=>!row.every(cell=>/^:?-{2,}:?$/.test(cell))).map((row,j)=><tr key={j} className="border-t border-border align-top">{row.map((cell,k)=><td key={k} className="p-2">{cell.replace(/\*\*/g,"")}</td>)}</tr>)}</tbody>
      </table>
    </div>;
  })}</div>;
}
export function GrowthMaterials({original,visualText,buttonClass,saveFile}){
  const [source,setSource]=useState("relatorio"),[query,setQuery]=useState("");
  const value=source==="relatorio"?original:visualText;
  const sections=useMemo(()=>sourceSections(value),[value]);
  const term=query.trim().toLocaleLowerCase("pt-BR");
  const filtered=sections.filter(section=>!term||[section.title,...section.lines].join("\n").toLocaleLowerCase("pt-BR").includes(term));
  return <section className="grid gap-3" aria-label="Material completo">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Documento">
      <button className={buttonClass} aria-pressed={source==="relatorio"} type="button" onClick={()=>{setQuery("");setSource("relatorio");}}>Relatório completo</button>
      {visualText&&<button className={buttonClass} aria-pressed={source==="visual"} type="button" onClick={()=>{setQuery("");setSource("visual");}}>Texto do painel de gráficos</button>}
    </div>
    <p className="text-sm text-muted-foreground">Os gráficos e suas escalas ficam no Comparativo; aqui ficam os textos, tabelas e referências para consulta.</p>
    <label className="grid gap-1 text-sm font-semibold">Buscar no documento
      <input className="min-h-10 rounded-md border border-border bg-background px-3" type="search" value={query} onChange={e=>setQuery(e.target.value)}/>
    </label>
    <button className={buttonClass+" w-fit"} type="button" onClick={()=>saveFile(source==="relatorio"?"pesquisa-atr.md":"painel-atr-texto.md",value,"text/markdown;charset=utf-8")}><Download size={15} aria-hidden="true"/> Baixar este material</button>
    {!filtered.length&&<p role="status">Nenhuma seção corresponde à busca.</p>}
    {filtered.map(({title,lines},i)=><details key={source+":"+i+":"+title} className="min-w-0 rounded-lg border border-border bg-card">
      <summary className="cursor-pointer p-3 font-semibold">{title}</summary>
      <DocumentSection lines={lines}/>
    </details>)}
  </section>;
}
