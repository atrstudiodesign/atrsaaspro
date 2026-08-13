import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const safeExt=(type:string)=>type==="image/png"?"png":type==="image/jpeg"?"jpg":type==="image/webp"?"webp":"";
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Método não permitido"},405);
 try{
  const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Não autenticado"},401);
  const url=Deno.env.get("SUPABASE_URL")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  const user=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}}),admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:ud,error:ue}=await user.auth.getUser();if(ue||!ud.user)return json({error:"Sessão inválida"},401);
  const {data:tid,error:te}=await user.rpc("current_tenant_id");if(te||!tid)return json({error:"Empresa ativa não encontrada"},403);
  const {data:canManage}=await user.rpc("can_manage_tenant",{target_tenant:tid});if(canManage!==true)return json({error:"Apenas owner/admin pode alterar a marca da empresa."},403);
  const form=await req.formData(),file=form.get("file");if(!(file instanceof File))return json({error:"Selecione uma imagem."},400);
  const ext=safeExt(file.type);if(!ext)return json({error:"Use PNG, JPG ou WEBP."},400);if(file.size>2097152)return json({error:"A logo deve ter no máximo 2 MB."},400);
  const path=`${tid}/logo.${ext}`,bytes=new Uint8Array(await file.arrayBuffer());
  const {error:uploadError}=await admin.storage.from("tenant-branding").upload(path,bytes,{contentType:file.type,upsert:true,cacheControl:"3600"});if(uploadError)return json({error:uploadError.message},400);
  const publicUrl=admin.storage.from("tenant-branding").getPublicUrl(path).data.publicUrl;
  const {data:tenant}=await admin.from("tenants").select("brand").eq("id",tid).single();const brand={...(tenant?.brand||{}),logo_url:`${publicUrl}?v=${Date.now()}`};
  const {error:updateError}=await admin.from("tenants").update({brand}).eq("id",tid);if(updateError)return json({error:updateError.message},400);
  await admin.from("audit_logs").insert({tenant_id:tid,actor_id:ud.user.id,action:"tenant.brand.logo.update",entity_type:"tenant",entity_id:tid,metadata:{mime_type:file.type,size_bytes:file.size}});
  return json({logo_url:brand.logo_url,brand});
 }catch(e){return json({error:(e as Error).message||"Não foi possível salvar a logo."},500)}
});