import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { http } from "@/lib/api";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { moduleStats, moduleTab, moduleTabs, readModuleStats } from "./module-summary.mjs";
import { amount } from "./model";
import SourceStamp from "./SourceStamp";

export default function ModuleDigest({ user, sources, allowed, overview, today, ads, feeds, synchronized, days }) {
  const groups = useOutletContext();
  const modules = Array.isArray(groups) ? groups.flatMap(group=>group.items) : [];
  const [tab,setTab]=useState("geral"),[selected,setSelected]=useState(null);
  const current=modules.find(item=>item.id===selected);
  const request=moduleStats[current?.id];
  const permitted=request && (!request.read||allowed(request.read)) && (!request.authorize||request.authorize(user));
  const shared=permitted && request.key && !request.special ? sources[request.key] : null;
  const [remote,setRemote]=useState(null);
  const tenant=user?.tenant_id || user?.tenant?.id;
  const path=permitted&&!request.special&&!shared&&tenant ? request.path : null;
  useEffect(()=>{
    if(!path||!selected)return;
    const controller=new AbortController();
    http.get(path,{signal:controller.signal,timeout:9000}).then(({data})=>{
      if(!controller.signal.aborted)setRemote({tenant,selected,state:"ready",data});
    }).catch(error=>{
      if(!controller.signal.aborted)setRemote({tenant,selected,state:error.response?.status===403?"forbidden":"error"});
    });
    return ()=>controller.abort();
  },[path,selected,tenant]);
  const show = id=>{setRemote(null);setSelected(id);};
  const source=shared||(remote?.tenant===tenant&&remote?.selected===selected?remote:null);
  let metrics=null;
  if(permitted&&request.special){
    metrics=request.key==="ads"
      ? [{label:"Conversões Ads",value:ads?.metric?.conversions},{label:"Investimento Ads",value:ads?.metric?.cost,currency:ads?.metric?.currency}]
      : [{label:"Fontes sincronizadas no período",value:feeds.some(feed=>feed.snap)?synchronized:null}];
  } else if(permitted&&source?.state==="ready") metrics=readModuleStats(request,source.data,today);
  const tabs=moduleTabs.filter(([id])=>modules.some(item=>moduleTab(item.id)===id));
  const group=modules.filter(item=>moduleTab(item.id)===tab);
  return <section className="atr-digest" aria-label="Painel por área">
    {tabs.length>0&&<div className="atr-digest-tabs" role="group" aria-label="Áreas do Dashboard">
      {[["geral","Geral"],...tabs].map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}
    </div>}
    {tab==="geral" ? overview : <section className="atr-digest-group" aria-label={tabs.find(([id])=>id===tab)?.[1]}>
      {group.map(({id, label, icon:Icon})=>{
        const spec=moduleStats[id];
        const cached=spec?.key ? sources[spec.key] : null;
        const headline=spec&&!spec.special&&(!spec.read||allowed(spec.read))&&(!spec.authorize||spec.authorize(user))&&cached?.state==="ready"
          ? readModuleStats(spec,cached.data,today)?.[0] : null;
        return <button key={id} type="button" className="atr-ops-box atr-digest-module" aria-haspopup="dialog" onClick={()=>show(id)}>
          <Icon size={17} aria-hidden="true"/><span><strong>{label}</strong>
          <small>{headline ? `${headline.label}: ${amount(headline.value)}` : "Abrir resumo"}</small></span>
        </button>;
      })}
    </section>}
    {current&&<ActionDialog title={current.label} description={request?.special?`Conta Google vinculada à empresa ativa · últimos ${days} dias completos, não atribuídos a ativos/clientes.`:"Resumo da empresa ativa."} onDismiss={()=>setSelected(null)}>
      <div className="atr-ops atr-digest-body">
        {metrics ? <>
          <dl className="atr-digest-metrics">{metrics.map(metric=><div key={metric.label}><dt>{metric.label}</dt><dd>{amount(metric.value,metric.currency)}</dd></div>)}</dl>
          {request?.special&&request.key==="ads"&&<SourceStamp feed={ads}/>}
          {request?.special&&request.key!=="ads"&&feeds.map(feed=><SourceStamp key={feed.id} feed={feed}/>)}
          {metrics.some(metric=>!Number.isFinite(metric.value))&&<p>Traço indica dado ainda não confirmado.</p>}
          </>
          : <p role="status">{!request ? "Sem indicador consolidado no Dashboard. Acesse a tela para consultar os dados."
            : !permitted||source?.state==="forbidden" ? "Resumo não disponível para este acesso."
            : !source&&path||(!source&&request.key&&!request.special) ? "Carregando indicadores…"
            : "Não foi possível confirmar os dados."}</p>}
        <Link className="atr-ops-link" to={current.to}>Abrir módulo <ArrowUpRight size={15} aria-hidden="true"/></Link>
      </div>
    </ActionDialog>}
  </section>;
}
