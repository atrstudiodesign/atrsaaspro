import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";
import {agencyPilotTenant} from "../_shared/agency-pilot-rollout.mjs";
import {lessons} from "./atlas.mjs";

const clips:Readonly<Record<string,string>>=lessons;
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info","Access-Control-Allow-Methods":"GET, OPTIONS"};
const baseHeaders={...cors,"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{status,headers:{...baseHeaders,"Content-Type":"application/json"}});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const query=new URL(req.url).searchParams;
 const id=query.get("lesson");
 if(req.method!=="GET"||req.body!==null||[...query.keys()].length!==1||!id||!Object.hasOwn(clips,id))return json({error:"Aula não encontrada."},404);
 const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:agencyAccessError(401)},401);
 try{
  const base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!base||!anon)return json({error:agencyAccessError(503)},503);
  const caller=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await caller.auth.getUser(token);
  if(error||!data.user)return json({error:agencyAccessError(401)},401);
  const access=await enforceAgencyAccess({token,actorId:data.user.id,expectedTenant:agencyPilotTenant,permission:"crm.read",scope:"status"});
  if(access.status!==200)return json({error:agencyAccessError(access.status)},access.status);
  const body=Uint8Array.from(atob(clips[id]),character=>character.charCodeAt(0));
  return new Response(body,{headers:{...baseHeaders,"Content-Type":"video/mp4","Content-Length":String(body.length)}});
 }catch{return json({error:agencyAccessError(503)},503);}
});
