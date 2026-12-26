import { useEffect,useState } from "react";
import { Link } from "react-router-dom";
import { http } from "@/lib/api";
import { acquisitionAssets,amount,assetSites,fullPeriod,productDomains,verifiedSiteReport } from "./model";
import SourceStamp from "./SourceStamp";

export default function AssetDetails({tenant,asset,clients,clientState,period}){
  const [clientId,setClientId]=useState("");
  const [result,setResult]=useState({status:"loading",rows:[]});
  const client=clients.find(row=>row.id===clientId);
  const selectedClient=asset==="client"?client?.id:null;
  useEffect(()=>{
    if(asset==="client"&&!selectedClient){setResult({status:"idle",rows:[]});return;}
    const controller=new AbortController();
    setResult({status:"loading",rows:[]});
    http.get("/growth/acquisition-asset-sites/"+asset+(selectedClient?"/"+encodeURIComponent(selectedClient):""),{signal:controller.signal,timeout:12000}).then(({data})=>{
      if(data?.tenant_id!==tenant||data?.asset!==asset||data?.client_id!==selectedClient||!Array.isArray(data.sites))throw Error("Escopo não confirmado.");
      if(!controller.signal.aborted)setResult({status:"ready",rows:assetSites(data.sites,tenant,asset,selectedClient),asset,clientId:selectedClient});
    }).catch(error=>{
      if(!controller.signal.aborted)setResult({status:error?.response?.status===403?"forbidden":"error",rows:[]});
    });
    return()=>controller.abort();
  },[tenant,asset,selectedClient]);
  const matching=result.asset===asset&&result.clientId===selectedClient?result.rows:[];
  const label=acquisitionAssets.find(([key])=>key===asset)?.[1];
  return <section className="atr-ops-box min-w-0" aria-label={"Contexto "+label}>
    <h2 className="font-display text-xl font-bold">{asset==="client"?"Aquisição por cliente":label+" | aquisição"}</h2>
    {asset==="client"?<>
      <label className="mt-3 block text-xs font-medium">Cliente cadastrado
       <select className="mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm sm:max-w-lg" value={clientId} onChange={e=>setClientId(e.target.value)} aria-label="Selecionar cliente">
        <option value="">Selecione um cliente</option>{clients.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
       </select>
      </label>
      {clientState!=="ready"&&<p role="status" className="mt-2 text-xs">Cadastro de clientes ainda não confirmado.</p>}
      {client&&<p className="mt-3 text-xs text-muted-foreground">Somente sites vinculados ao cadastro de {client.name} pelo identificador do cliente. <Link className="text-primary" to="/app/clientes" state={{dashboardSearch:client.name}}>Abrir cadastro</Link>.</p>}
      {!client&&<p className="mt-3 text-xs text-muted-foreground">Selecione um cliente para consultar suas fontes; nenhuma métrica é herdada da agência.</p>}
    </>:<p className="mt-2 break-all text-xs text-muted-foreground">{productDomains[asset]} · Somente este endereço; assinatura e receita ficam no Command Center.</p>}
    {(asset!=="client"||client)&&<>
      {result.status==="loading"&&<p role="status" className="mt-3 text-xs">Consultando fontes do ativo…</p>}
      {["error","forbidden"].includes(result.status)&&<p role="status" className="mt-3 text-xs">Não foi possível confirmar as fontes deste ativo.</p>}
      {result.status==="ready"&&!matching.length&&<p role="status" className="mt-3 text-sm">— Nenhuma fonte de site vinculada de forma confirmada a este ativo. Nenhum número de outro ativo foi utilizado.</p>}
      {matching.map(site=><article className="mt-4 min-w-0 rounded-xl border border-border p-4" key={site.id}>
        <h3 className="font-semibold break-all">{site.domain}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {[
            ["analytics","Google Analytics 4",[["sessions","Sessões"],["views","Visualizações"],["users","Usuários"]]],
            ["search_console","Search Console",[["clicks","Cliques"],["impressions","Impressões"]]]
          ].map(([kind,name,fields])=>{
            const report=verifiedSiteReport(site,kind);
            const exact=fullPeriod(report?.period,period);
            return <div key={kind} className="min-w-0 rounded-lg border border-border p-3">
              <h4 className="font-medium">{name}</h4>
              <dl className="mt-2 grid gap-3 grid-cols-2">{fields.map(([k,title])=><div key={k}><dt className="text-xs text-muted-foreground">{title} no filtro</dt><dd className="text-xl font-semibold">{exact?amount(report.value[k]):"—"}</dd>
              {report&&!exact&&<small className="text-muted-foreground">Última janela: {amount(report.value[k])}</small>}</div>)}</dl>
              <SourceStamp source={name} property={report?report.property+" · "+report.host:null} actual={report?.period} requested={period} collectedAt={report?.collectedAt} note={!report?"Fonte ainda não confirmada; não estimada.":exact?"Totais confirmados na janela informada.":"Última janela diferente do filtro; não foi rateada."}/>
            </div>;
          })}
        </div>
      </article>)}
      <Link to="/app/seo" className="atr-ops-link mt-4">Abrir cadastro de sites em SEO</Link>
    </>}
  </section>;
}
