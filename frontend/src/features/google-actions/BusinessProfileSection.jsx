import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { http, apiError } from "@/lib/api";
import {businessLocationInput} from "./sync-health.mjs";

const button = "rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50";

export default function BusinessProfileSection({onUpdated}) {
  const [status,setStatus]=useState(null);
  const [properties,setProperties]=useState(null);
  const [selected,setSelected]=useState("");
  const [manual,setManual]=useState("");
  const [busy,setBusy]=useState("");
  const [notice,setNotice]=useState(null);
  const lock=useRef(false);
  const refresh=async()=>{
    const {data}=await http.get("/google-insights?mode=business-status");
    setStatus(data);
    setSelected(data?.location?.id||"");
  };
  const run=async(label,step)=>{
    if(lock.current)return;
    lock.current=true;
    setBusy(label);
    setNotice(null);
    try{await step();}
    catch(error){setNotice({kind:"error",text:apiError(error.response?.data?.error,"Não foi possível consultar o Perfil da Empresa. Tente novamente.")});}
    finally{lock.current=false;setBusy("");}
  };
  useEffect(()=>{run("Verificando autorização…",refresh);},[]);
  return <section id="perfil-da-empresa" className="space-y-3 rounded-xl border border-border bg-card p-5" aria-labelledby="business-title">
    <div className="flex items-start gap-3">
      <MapPin size={19} aria-hidden="true" className="mt-0.5 text-primary"/>
      <div><h2 id="business-title" className="font-display font-semibold">Perfil da Empresa no Google</h2>
      <p className="mt-1 text-xs text-muted-foreground">Leve ao Dashboard as impressões na Pesquisa e no Maps, cliques no site e em ligar, e pedidos de rota. O SaaS só consulta métricas, não edita a ficha.</p></div>
    </div>
    {status&&<p className="text-xs">{!status.authorized?"Autorização Google pendente.":status.location?<><strong>{status.location.label}</strong>{status.synced_at&&<> · Última consulta: {new Date(status.synced_at).toLocaleString("pt-BR")}</>}</>:"Autorizado. Busque e selecione a ficha da empresa."}</p>}
    {status?.can_manage&&<div className="flex flex-wrap gap-2">
      <button className={button} type="button" disabled={Boolean(busy)} onClick={()=>run("Abrindo autorização no Google…",async()=>{
        const {data}=await http.post("/google-oauth/business-start");
        const authorization=new URL(data.authorization_url);
        if(authorization.origin!=="https://accounts.google.com")throw new Error("URL inválida");
        window.location.assign(authorization.toString());
      })}>{status.authorized?"Autorizar novamente":"Autorizar Perfil da Empresa"}</button>
      {status.authorized&&<>
        <button className={button} type="button" disabled={Boolean(busy)} onClick={()=>run("Buscando fichas autorizadas…",async()=>{
          const {data}=await http.get("/google-insights?mode=business-discover",{timeout:65000});
          setProperties(data.properties||[]);
          if(!data.properties?.length)setNotice({kind:"info",text:"O Google não retornou fichas para esta conta. Confira se ela é proprietária ou administradora da ficha."});
          else if(data.truncated)setNotice({kind:"info",text:"A lista foi limitada. Se a ficha não aparecer, autorize a conta que a gerencia diretamente."});
        })}>Buscar minhas fichas</button>
        <button className={button} type="button" disabled={Boolean(busy)||!selected} onClick={()=>run("Consultando métricas do Perfil da Empresa…",async()=>{
          const {data}=await http.post("/google-insights?mode=business-sync",{location_id:selected},{timeout:65000});
          await refresh();
          onUpdated?.();
          setNotice({kind:"info",text:data.days_with_data?"Métricas confirmadas pelo Google e disponíveis no Dashboard.":"Ficha vinculada. O Google ainda não retornou métricas diárias para o período."});
        })}>{selected===status.location?.id?"Atualizar métricas":"Vincular ficha e coletar"}</button>
        <button className={button} type="button" disabled={Boolean(busy)} onClick={()=>{
          if(!window.confirm("Desvincular apenas o Perfil da Empresa e remover suas métricas do Dashboard? Search Console, Analytics e Google Ads não serão alterados."))return;
          run("Desvinculando o Perfil da Empresa…",async()=>{
            await http.delete("/google-oauth/business-disconnect");
            setProperties(null);
            await refresh();
            onUpdated?.();
            setNotice({kind:"info",text:"O Perfil da Empresa foi desvinculado deste SaaS."});
          });
        }}>Desvincular perfil</button>
      </>}
    </div>}
    {properties?.length>0&&<label className="block max-w-lg text-xs font-semibold">Ficha do Google
      <select value={selected} onChange={event=>setSelected(event.target.value)} disabled={Boolean(busy)} className="mt-1 w-full rounded-md border border-border bg-background p-2">
        <option value="">Selecione a ficha para o Dashboard</option>
        {status?.location&&!properties.some(item=>item.id===status.location.id)&&<option value={status.location.id}>{status.location.label}</option>}
        {properties.map(item=><option key={item.id} value={item.id}>{item.label} ({item.id.split("/").pop()})</option>)}
      </select>
    </label>}
    {status?.authorized&&status?.can_manage&&<div className="rounded-md border border-border p-3 space-y-2"><p className="text-xs text-muted-foreground">Se a descoberta de fichas não estiver disponível, use o ID do Perfil da Empresa que você administra (Google → Configurações do Perfil → Configurações avançadas). O SaaS só grava após a API Google confirmar a ficha e a consulta de métricas.</p><div className="flex flex-wrap items-end gap-3"><label className="text-xs font-semibold">ID oficial do Perfil<input className="mt-1 block rounded-md border border-border bg-background p-2" value={manual} onChange={e=>setManual(e.target.value)} maxLength={40} placeholder="ID numérico do Perfil" disabled={Boolean(busy)}/></label><button type="button" className={button} disabled={Boolean(busy)||!businessLocationInput(manual)} onClick={()=>run("Validando ficha informada no Google…",async()=>{const id=businessLocationInput(manual);const {data}=await http.post("/google-insights?mode=business-sync",{location_id:id},{timeout:65000});if(data?.location?.id!==id)throw Error("O Google não confirmou a ficha.");await refresh();onUpdated?.();setManual("");setNotice({kind:"info",text:data.days_with_data?"Ficha validada e métricas disponíveis no Dashboard.":"Ficha validada; Google ainda não retornou métricas."});})}>Validar ID e vincular</button></div><p className="text-xs text-muted-foreground">Se o Google informar cota zero, <a href="https://developers.google.com/my-business/content/prereqs#request-access" target="_blank" rel="noopener noreferrer" className="underline">solicite acesso básico às APIs do Perfil</a> no projeto OAuth; não é aumento de cota.</p></div>}
    {busy&&<p role="status" className="text-xs text-muted-foreground">{busy}</p>}
    {notice&&<p role={notice.kind==="error"?"alert":"status"} className={notice.kind==="error"?"text-xs text-destructive":"text-xs text-muted-foreground"}>{notice.text}</p>}
    {!status&&!busy&&<button className={button} type="button" onClick={()=>run("Verificando autorização…",refresh)}>Tentar novamente</button>}
  </section>;
}
