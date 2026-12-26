import { timingSafeEqual } from 'node:crypto';
const PROJECT='https://yieztrbgvkzfcghaqfcs.supabase.co';
const SECRET_NAME='engajar_resend_sending_key';
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&a.length>0&&timingSafeEqual(Buffer.from(a),Buffer.from(b));

// Internal production provisioning only. It never returns the key or sends emails.
export function createHandler({env=process.env,fetcher=fetch}={}) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    if (req.method!=='POST') return res.status(405).json({error:'Método inválido.'});
    if (env.VERCEL_ENV!=='production'||req.headers.host!=='saas.atrstudio.com.br') return res.status(404).json({error:'Indisponível.'});
    const token=typeof req.headers.authorization==='string'?req.headers.authorization.match(/^Bearer ([a-f0-9-]{72})$/)?.[1]:null;
    if (!token) return res.status(401).json({error:'Não autorizado.'});
    const service=env.SUPABASE_SERVICE_ROLE_KEY, key=env.RESEND_API_KEY;
    if (!service||!key||!/^re_[A-Za-z0-9_-]{20,}$/.test(key)) return res.status(503).json({error:'Configuração ausente.'});
    const rpc=async(name,args={})=>{
      const r=await fetcher(`${PROJECT}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!r.ok) throw Error('rpc');
      return r.json();
    };
    try {
      const expected=await rpc('read_integration_secret',{secret_name:'atr_engajar_worker_secret'});
      if(!safeEqual(token,expected)||await rpc('engajar_owner_current')!==true) return res.status(403).json({error:'Não autorizado.'});
      if(await rpc('api_rate_allow',{p_bucket_key:'engajar-resend-config',p_max_hits:2,p_window_seconds:60})!==true) return res.status(429).json({error:'Limite.'});
      const existing=await rpc('read_integration_secret',{secret_name:SECRET_NAME});
      if(existing&&!safeEqual(existing,key)) return res.status(409).json({error:'Credencial já cadastrada; rotação exige revisão.'});
      if(!existing) await rpc('store_integration_secret',{secret_name:SECRET_NAME,secret_value:key});
      return res.status(200).json({configured:true});
    } catch { return res.status(503).json({error:'Não foi possível configurar.'}); }
  };
}
export default createHandler();
