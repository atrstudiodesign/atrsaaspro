import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowUpRight, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { http } from "@/lib/api";
import { checkShopSource, healthSources } from "./model.mjs";

const states={
  confirmed:["Leitura confirmada","text-primary"],
  invalid:["Resposta não confirmada","text-destructive"],
  restricted:["Acesso recusado","text-destructive"],
  unavailable:["Leitura indisponível","text-destructive"],
  pending:["Verificando…","text-muted-foreground"],
};
const checkedTime=new Intl.DateTimeFormat("pt-BR",{timeStyle:"medium"});
export default function ShopHealthPanel({ catalog, orders, demands, portfolio }) {
  const sources=useMemo(()=>healthSources({catalog,orders,demands,portfolio}),[catalog,orders,demands,portfolio]);
  const [attempt,setAttempt]=useState(0);
  const [report,setReport]=useState(null);

  useEffect(()=>{
    const controller=new AbortController();
    const read=endpoint=>http.get(endpoint,{signal:controller.signal,timeout:10000}).then(({data})=>data);
    void Promise.all(sources.map(async source=>[source.key,await checkShopSource(source,read)])).then(rows=>{
      if (!controller.signal.aborted) setReport({at:new Date(),sources,attempt,results:Object.fromEntries(rows)});
    });
    return ()=>controller.abort();
  },[sources,attempt]);

  const current=report?.sources===sources&&report?.attempt===attempt?report:null;
  const loading=!current;
  const confirmed=current?Object.values(current.results).filter(x=>x.state==="confirmed").length:null;
  const attention=confirmed===null?null:sources.length-confirmed;
  return <>
    <ModuleOverview title="Saúde da operação da ATR Shop" description="Confirma se as fontes de dados internas respondem para o seu perfil na empresa ativa." loading={loading} actionLabel="Ver fontes"
      cards={[["Fontes verificadas",sources.length],["Leituras confirmadas",confirmed],["Precisam de atenção",attention]]}/>
    <section id="module-details" tabIndex={-1} data-testid="shop-health-details" aria-labelledby="shop-health-sources" className="atr-module-details-anchor space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div><h2 id="shop-health-sources" className="flex items-center gap-2 font-display font-semibold"><Activity size={18} aria-hidden="true" className="text-primary"/> Fontes internas</h2>
        <p className="mt-1 text-sm text-muted-foreground" role="status">{loading?"Consultando fontes…":`Última verificação: ${checkedTime.format(current.at)} (hora local)`}</p></div>
        <button type="button" disabled={loading} onClick={()=>setAttempt(value=>value+1)}
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">
          <RefreshCw size={15} aria-hidden="true"/> Verificar novamente
        </button>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {sources.map(source=>{
          const result=current?.results[source.key];
          const [label,tone]=states[result?.state||"pending"];
          return <li key={source.key} className="rounded-xl border border-border bg-card p-4">
            <h3 className="font-semibold">{source.title}</h3>
            <p className={`mt-2 text-sm ${tone}`}>{label}</p>
            {result?.state==="confirmed"&&<p className="mt-1 text-xs text-muted-foreground">Resposta a partir deste navegador: {result.elapsed} ms</p>}
            <Link to={`?secao=${source.section}`} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              Abrir {source.title.toLocaleLowerCase("pt-BR")} <ArrowUpRight size={14} aria-hidden="true"/>
            </Link>
          </li>;
        })}
      </ul>
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Este diagnóstico é só de leitura. Não verifica o formulário público, pagamentos nem webhooks da loja original, e não altera registros.</p>
    </section>
  </>;
}
