const BASE="https://yieztrbgvkzfcghaqfcs.supabase.co";
const SOURCE="https://akcmkokhfolwtiofcagj.supabase.co/functions/v1/atr-saas-command-center";
const OWNER="3137dca3-ea84-4ef8-a78e-f8390800a843";
const TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
const keys=["companies_registered","companies_enabled","subscription_records","companies_with_subscription","ambiguous_companies","unlinked_records","active_status","trialing_status","trial_valid","past_due_status","canceled_status","suspended_status"];
const valid=data=>data?.source==="ATR_OS"&&data?.project==="akcmkokhfolwtiofcagj"&&data?.status==="ok"&&Number.isFinite(Date.parse(data?.checked_at))&&Date.parse(data.checked_at)<=Date.now()+300000&&keys.every(k=>Number.isSafeInteger(data[k])&&data[k]>=0)&&data.trial_valid<=data.trialing_status&&data.companies_enabled<=data.companies_registered&&data.companies_with_subscription<=data.companies_registered;
export function makeHandler(env=process.env,fetcher=fetch){
 return async(req,res)=>{
  res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Método não permitido."});}
  const bearer=String(req.headers.authorization||"");
  if(!/^Bearer [A-Za-z0-9_.-]{20,8192}$/.test(bearer))return res.status(401).json({error:"Entre para continuar."});
  const base=String(env.SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL||"").replace(/\/$/,"");
  const anon=env.SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY;
  if(base!==BASE||!anon||!service)return res.status(503).json({error:"Fonte ATR OS não configurada."});
  try{
   const auth=await fetcher(BASE+"/auth/v1/user",{headers:{apikey:anon,Authorization:bearer},redirect:"error",signal:AbortSignal.timeout(4000)});
   if(!auth.ok)return res.status([401,403].includes(auth.status)?401:502).json({error:"Sessão não confirmada."});
   const user=await auth.json();
   if(user?.id!==OWNER||String(user?.email||"").toLowerCase()!=="tramposshop@gmail.com"||!user?.email_confirmed_at)return res.status(403).json({error:"Consulta restrita ao Super Admin autorizado."});
   const serviceHeaders={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
   const p=await fetcher(BASE+"/rest/v1/profiles?id=eq."+OWNER+"&select=id,role,is_super_admin,tenant_id,active_tenant_id",{headers:serviceHeaders,redirect:"error",signal:AbortSignal.timeout(4000)});
   if(!p.ok)return res.status(502).json({error:"Perfil não confirmado."});
   const profile=(await p.json())?.[0];
   if(profile?.id!==OWNER||profile?.is_super_admin!==true||!["owner","admin"].includes(profile?.role)||(profile?.active_tenant_id||profile?.tenant_id)!==TENANT)return res.status(403).json({error:"Consulta restrita à empresa ATR ativa."});
   const limit=await fetcher(BASE+"/rest/v1/rpc/api_rate_allow",{method:"POST",headers:serviceHeaders,body:JSON.stringify({p_bucket_key:"command-center-os:"+OWNER,p_max_hits:2,p_window_seconds:60}),redirect:"error",signal:AbortSignal.timeout(4000)});
   if(!limit.ok)return res.status(503).json({error:"Fonte indisponível."});
   if(await limit.json()!==true)return res.status(429).json({error:"Aguarde antes de atualizar."});
   // The only forwarded user credential is the already-verified owner's token, to the fixed ATR OS source.
   // The source independently validates the issuer and exact owner/tenant before its private RPC.
   const response=await fetcher(SOURCE,{headers:{Authorization:bearer},redirect:"error",signal:AbortSignal.timeout(12000)});
   if(!response.ok)return res.status(response.status===429?429:response.status===403?403:503).json({error:"Fonte ATR OS ainda não confirmada."});
   const data=await response.json();
   if(!valid(data))return res.status(502).json({error:"Resposta da fonte ATR OS inválida."});
   return res.status(200).json({source:"ATR_OS",project:"akcmkokhfolwtiofcagj",status:"ok",checked_at:data.checked_at,...Object.fromEntries(keys.map(k=>[k,data[k]]))});
  }catch{return res.status(503).json({error:"Não foi possível confirmar os dados ATR OS. Tente novamente."});}
 };
}
export default makeHandler();
