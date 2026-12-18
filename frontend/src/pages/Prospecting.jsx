import {useCallback,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {useAuth} from "@/context/AuthContext";
import {http,requestError} from "@/lib/api";
import {prospectingAllowed,prospectingCanSeed,prospectingCanWrite} from "@/features/prospecting/access.mjs";
import {normalizeProspectingSeed} from "@/features/prospecting/seed.mjs";
import ProspectingPanel from "@/features/prospecting/ProspectingPanel";
const route="/prospecting";
const chrome={minHeight:"100dvh",background:"#0b0d0c",color:"#f2f5f3"};
const top={display:"flex",justifyContent:"space-between",flexWrap:"wrap",alignItems:"center",gap:12,padding:"12px clamp(12px,3vw,36px)",borderBottom:"1px solid #252b27",color:"#ccd5cf",fontSize:13};
export default function Prospecting(){
 const {user}=useAuth();
 const [epoch,setEpoch]=useState(0),[pending,setPending]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const request=useCallback(async(payload)=>{try{return (payload?await http.post(route,payload):await http.get(route)).data;}catch(e){throw new Error(requestError(e,"Não foi possível acessar o painel de prospecção."));}},[]);
 if(!prospectingAllowed(user))return <Navigate to="/app" replace/>;
 const canSeed=prospectingCanSeed(user);
 async function review(f){
  setPending(null);setMessage("");
  if(!f)return;
  if(f.size>262144){setMessage("Selecione só o dados-iniciais.json, não o ZIP.");return;}
  try{setPending(normalizeProspectingSeed(JSON.parse(await f.text())));}catch(e){setMessage("Não foi possível ler o dados-iniciais.json deste pacote.");}
 }
 async function importSeed(){
  if(!pending||busy||!canSeed)return;
  setBusy(true);setMessage("");
  try{
   const result=await request(pending);
   setMessage(result.alreadyImported?"Esta base já foi importada. Nenhum registro foi alterado.":"Base inicial conferida. Registros existentes foram preservados.");
   setEpoch(n=>n+1);setPending(null);
  }catch(e){setMessage(e.message);}finally{setBusy(false);}
 }
 return <div style={chrome}>
  <div style={top}>
   <Link to="/app/crm">← Voltar ao CRM</Link>
   {canSeed&&<details><summary style={{cursor:"pointer"}}>Importar base inicial</summary>
    <div style={{display:"grid",gap:8,maxWidth:"min(380px,80vw)",paddingBlock:8}}>
     <label>Selecione o <strong>dados-iniciais.json</strong> do ZIP enviado.
      <input aria-label="Arquivo de dados iniciais" type="file" accept=".json,application/json" onChange={e=>{review(e.target.files?.[0]);e.target.value="";}}/></label>
     {pending&&<><p>{pending.records.leads.length} leads, {pending.records.posts.length} posts e {pending.records.schedules.length} agendamentos. A importação não sobrescreve registros existentes.</p>
      <button type="button" style={{color:"#72e891",textAlign:"left"}} disabled={busy} onClick={importSeed}>{busy?"Importando…":"Confirmar importação"}</button></>}
     {message&&<p role="status">{message}</p>}
    </div></details>}
  </div>
  <ProspectingPanel key={user.id+":"+user.tenant_id+":"+epoch} request={request} canWrite={prospectingCanWrite(user)}/>
 </div>;
}
