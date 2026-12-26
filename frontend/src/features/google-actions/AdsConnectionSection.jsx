import { useRef,useState } from "react";
import { Megaphone } from "lucide-react";
import { http,apiError } from "@/lib/api";

const button="rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50";
export default function AdsConnectionSection({connected,linked,onLinked}) {
  const [options,setOptions]=useState(null),[value,setValue]=useState("");
  const [notice,setNotice]=useState(null),[busy,setBusy]=useState("");
  const lock=useRef(false);
  const run=async(label,step)=>{
    if(lock.current)return;
    lock.current=true;setBusy(label);setNotice(null);
    try{await step();}
    catch(e){setNotice({error:true,text:apiError(e.response?.data?.error||e.message,"Não foi possível consultar as contas Google Ads.")});}
    finally{lock.current=false;setBusy("");}
  };
  return <section id="google-ads" className="space-y-3 rounded-xl border border-border bg-card p-5" aria-labelledby="ads-title">
    <div className="flex items-start gap-3"><Megaphone size={19} aria-hidden="true" className="mt-0.5 text-primary"/>
      <div><h2 id="ads-title" className="font-display font-semibold">Google Ads</h2>
      <p className="mt-1 text-xs text-muted-foreground">Consulte investimento, cliques, impressões e conversões da conta selecionada. Nenhum anúncio ou orçamento será alterado.</p></div>
    </div>
    <p className="text-xs">{linked?`Conta vinculada: ${linked}`:connected?"Nenhuma conta vinculada ao Dashboard.":"Conecte a Conta Google que tem acesso ao Ads."}</p>
    <button type="button" className={button} disabled={!connected||Boolean(busy)} onClick={()=>run("Consultando contas autorizadas…",async()=>{
      setOptions(null);setValue("");
      const {data}=await http.get("/google-insights?mode=ads-discover",{timeout:35000});
      if(!Array.isArray(data?.properties))throw new Error(data?.message||"Reconecte a Conta Google antes de consultar o Ads.");
      setOptions(data.properties);
      if(!data.properties.length)setNotice({text:"Esta Conta Google não tem acesso direto a nenhuma conta do Ads."});
    })}>Buscar minhas contas de anúncios</button>
    {options?.length>0&&<div className="flex flex-wrap items-end gap-3">
      <label className="block min-w-0 text-xs">Conta de anúncios
        <select className="mt-1 block rounded-md border border-border bg-background p-2" value={value} disabled={Boolean(busy)} onChange={e=>setValue(e.target.value)}>
          <option value="">Selecione a conta da empresa</option>
          {options.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <button type="button" className={button} disabled={!value||Boolean(busy)} onClick={()=>run("Validando a conta e consultando métricas…",async()=>{
        const {data}=await http.post("/google-insights?mode=ads-link",{customer_id:value},{timeout:55000});
        if(data?.customer_id!==value)throw new Error(data?.message||"O Google não confirmou a vinculação.");
        onLinked?.(value);
        setNotice({text:data.days_with_data?"Conta vinculada. Métricas reais disponíveis no Dashboard.":"Conta vinculada; a API não retornou linhas no período. Isso não confirma veiculação, moeda ou saldo."});
      })}>Validar e vincular conta</button>
    </div>}
    {busy&&<p role="status" className="text-xs text-muted-foreground">{busy}</p>}
    {notice&&<p role={notice.error?"alert":"status"} className={notice.error?"text-xs text-destructive":"text-xs text-muted-foreground"}>{notice.text}</p>}
  </section>;
}
