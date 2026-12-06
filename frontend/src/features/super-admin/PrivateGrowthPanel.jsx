import PrivateQuoteTable from "./PrivateQuoteTable";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, BarChart3, Clipboard, Download, LockKeyhole } from "lucide-react";
import { http } from "@/lib/api";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { GrowthComparison, GrowthMaterials } from "./GrowthComparison";
import { growthCsv, parseGrowthPlan, readComparison } from "./growth-plan.mjs";

const action="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-semibold hover:bg-secondary";
const tones={br:"#15754a",pt:"#2458a8",ao:"#a55311"};
function saveFile(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const link=document.createElement("a");
  link.href=url;
  link.download=name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function ReportTable({table}){
  if(!table?.rows.length)return <p className="text-sm text-muted-foreground">Sem valores disponíveis neste recorte.</p>;
  return <div className="overflow-x-auto rounded-md border border-border" tabIndex={0} aria-label="Tabela rolável">
    <table className="w-full min-w-[480px] text-left text-sm">
      <thead className="bg-secondary"><tr>{table.head.map((header,i)=><th key={i} scope="col" className="p-3">{header}</th>)}</tr></thead>
      <tbody>{table.rows.map((row,i)=><tr className="border-t border-border align-top" key={i}>{row.map((value,j)=>j===0?<th scope="row" key={j} className="p-3 font-semibold">{value}</th>:<td className="p-3" key={j}>{value}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}
function GrowthReport({onDismiss}){
  const [result,setResult]=useState(null),[status,setStatus]=useState("loading"),[attempt,setAttempt]=useState(0);
  const [market,setMarket]=useState("all"),[pickedView,setView]=useState(null),[detail,setDetail]=useState(null),[feedback,setFeedback]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    http.get("/private-growth-report",{signal:controller.signal}).then(({data})=>{
      if(controller.signal.aborted)return;
      if(typeof data?.markdown!=="string") {setStatus("error");return;}
      setResult(data);setStatus("ready");
    }).catch(error=>{if(!controller.signal.aborted)setStatus(error.response?.status===403?"denied":"error");});
    return ()=>controller.abort();
  },[attempt]);
  const plan=useMemo(()=>parseGrowthPlan(result?.markdown),[result]);
  const compare=useMemo(()=>readComparison(result?.comparison),[result]);
  const view=pickedView ?? (compare ? "comparativo" : "mercados");
  const regions=plan?.regions.filter(region=>market==="all"||market===region.id)??[];
  const copy=async()=>{
    try { await navigator.clipboard.writeText(plan.notes.map((line,i)=>`${i+1}. ${line}`).join("\n"));setFeedback("Próximos passos copiados."); }
    catch {setFeedback("Não consegui copiar. Você pode selecionar os passos abaixo.");}
  };
  const allocationChart = plan ? <figure className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <figcaption className="font-semibold">Distribuição planejada de conteúdo por mercado</figcaption>
            {plan.regions.map(region=><div className="grid gap-1" key={region.id}>
              <div className="flex justify-between gap-2 text-sm"><span>{region.label}</span><strong>{region.allocation==null?"Não informado":region.allocation+"%"}</strong></div>
              {region.allocation!=null&&<div className="h-3 overflow-hidden rounded bg-secondary" aria-hidden="true"><div className="h-full rounded" style={{width:region.allocation+"%",backgroundColor:tones[region.id]}}/></div>}
            </div>)}
          </figure> : null;
  return <><ActionDialog wide title="Plano de expansão ATR" description="Pesquisa privada. Preços e metas são o retrato do relatório, não resultados em tempo real." onDismiss={onDismiss}>
    <div className="grid gap-4">
      {status==="loading"&&<p role="status">Carregando a pesquisa…</p>}
      {status==="denied"&&<p role="alert">Acesso restrito à conta autorizada na empresa principal da ATR.</p>}
      {status==="error"&&<div><p role="alert">Não foi possível carregar a pesquisa.</p><button className={action} type="button" onClick={()=>{setStatus("loading");setAttempt(n=>n+1);}}>Tentar novamente</button></div>}
      {result&&<div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-muted-foreground">Pesquisa: {String(result.research_day||"").split("-").reverse().join("/")}</span>
        <button className={action} type="button" onClick={()=>saveFile("pesquisa-atr.md",result.markdown,"text/markdown;charset=utf-8")}><Download size={16} aria-hidden="true"/> Baixar pesquisa original</button>
      </div>}
      {status==="ready"&&!plan&&<p role="status">O material está disponível para download, mas não há uma tabela estruturada para desenhar o gráfico.</p>}
      {plan&&<>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Visão do plano">
          {[["mercados","Mercados"],...(compare?[["comparativo","Comparativo"]]:[]),["instagram","Instagram"],["acoes","Próximos passos"],["documentos","Material completo"],["cotacao","Cotação"]].map(([id,label])=><button key={id} className={action+(view===id?" border-primary text-primary":"")} type="button" aria-pressed={view===id} onClick={()=>{setFeedback("");setView(id);}}>{label}</button>)}
        </div>
        {view==="comparativo"&&compare&&<GrowthComparison data={compare} buttonClass={action} saveFile={saveFile}/>}
        {view==="documentos"&&<GrowthMaterials original={result.markdown} visualText={compare?.visualText} buttonClass={action} saveFile={saveFile}/>}
        {view==="cotacao"&&<PrivateQuoteTable/>}
        {view==="mercados"&&<>
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-semibold">Mercado
              <select className="min-h-10 rounded-md border border-border bg-background px-3" value={market} onChange={e=>setMarket(e.target.value)}>
                <option value="all">Todos</option>{plan.regions.map(region=><option key={region.id} value={region.id}>{region.label}</option>)}
              </select>
            </label>
            <button className={action} type="button" onClick={()=>saveFile("expansao-atr.csv","\uFEFF"+growthCsv(regions),"text/csv;charset=utf-8")}><Download size={16} aria-hidden="true"/> Exportar seleção</button>
          </div>
          {market==="all"&&allocationChart}
          <p className="text-sm text-muted-foreground">A ordem indica por onde começar em cada mercado. Os valores são referências ou propostas do material; não somam moedas nem representam vendas.</p>
          <div className="grid gap-3 xl:grid-cols-3">
            {regions.map(region=><section className="min-w-0 rounded-lg border border-border bg-card p-4" key={region.id}>
              <h3 className="font-semibold">{region.label} <span className="ml-1 text-xs text-muted-foreground">{region.currency}</span></h3>
              <ol className="my-3 grid gap-2" aria-label={`Ordem de entrada em ${region.label}`}>
                {region.rows.map(row=><li key={row.rank}>
                  <button type="button" className={action+" w-full justify-start text-left"} onClick={()=>setDetail({row,region})} aria-haspopup="dialog">
                    <span className="min-w-6 rounded-md bg-secondary p-1 text-center tabular-nums">{row.rank}º</span>
                    <span className="min-w-0"><strong className="block">{row.product}</strong><small className="block text-muted-foreground">{row.price}</small></span>
                  </button>
                </li>)}
              </ol>
              <button className={action} type="button" aria-haspopup="dialog" onClick={()=>setDetail({region})}>Ver concorrentes <ArrowUpRight size={14} aria-hidden="true"/></button>
            </section>)}
          </div>
        </>}
        {view==="instagram"&&<>
          {allocationChart}
          <h3 className="font-semibold">Metas para 30 dias</h3><ReportTable table={plan.targets}/>
          <h3 className="font-semibold">Calendário editorial de 14 dias</h3><ReportTable table={plan.calendar}/>
        </>}
        {view==="acoes"&&<>
          <button className={action+" w-fit"} type="button" onClick={copy}><Clipboard size={16} aria-hidden="true"/> Copiar próximos passos</button>
          <p role="status" className="text-sm">{feedback}</p>
          <ul className="grid gap-2">{plan.notes.map((line,i)=><li key={i} className="rounded-md border border-border bg-card p-3 text-sm">{line}</li>)}</ul>
        </>}
      </>}
    </div>
  </ActionDialog>
    {detail&&<ActionDialog wide title={detail.row?detail.row.product:`Concorrentes · ${detail.region.label}`} onDismiss={()=>setDetail(null)}>
      {detail.row ? <dl className="grid gap-3 text-sm">{[["Nicho",detail.row.niche],["Posicionamento",detail.row.angle],["Preço no relatório",detail.row.price],["Canal",detail.row.channel]].map(([label,value])=><div key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}</dl>
        : <div className="grid gap-3">{detail.region.competitors.map((table,i)=><ReportTable key={i} table={table}/>)}</div>}
    </ActionDialog>}
  </>;
}
export default function PrivateGrowthPanel(){
  const [open,setOpen]=useState(false);
  return <section className="rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-3"><BarChart3 size={22} className="text-primary" aria-hidden="true"/><div>
        <h2 className="font-semibold">Plano de expansão ATR</h2><p className="text-sm text-muted-foreground">Mercados, concorrentes e metas de crescimento.</p>
      </div></div>
      <button type="button" className={action} aria-haspopup="dialog" onClick={()=>setOpen(true)}><LockKeyhole size={15} aria-hidden="true"/> Abrir painel privado</button>
    </div>
    {open&&<GrowthReport onDismiss={()=>setOpen(false)}/>}
  </section>;
}
