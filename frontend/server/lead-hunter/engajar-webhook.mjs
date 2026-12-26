// One provider endpoint, two isolated consumers; do not create another Resend endpoint.
// Caller MUST verify the original Resend signature before using this relay.
// The Engajar API independently verifies the signature, recipients and mailbox.
const ENDPOINT='https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/engajar-api?action=webhook&mailbox=961ca7f8-4d3d-4f1e-bed2-54035c517f65';
const ALIAS=/^engajar-(?:(?:test|a)-)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}@reply\.atrstudio\.com\.br$/i;
const SENDER='comercial@saas.atrstudio.com.br';
const OUTBOUND=new Set(['email.delivered','email.bounced','email.complained','email.suppressed']);
function address(v){const s=String(v??'').trim();return (s.match(/<([^<>]+)>$/)?.[1]??s).trim().toLowerCase();}
export function engajarEventKind(event){
  const d=event?.data??{};
  if(event?.type==='email.received')return Array.isArray(d.to)&&d.to.some(v=>ALIAS.test(address(v)))?'inbound':null;
  return OUTBOUND.has(event?.type)&&address(d.from)===SENDER?'outbound':null;
}
export async function forwardEngajarWebhook(raw,headers,fetchImpl=fetch){
  try{
    if(typeof raw!=='string'||Buffer.byteLength(raw)>65536)return false;
    const signed=Object.fromEntries(['svix-id','svix-timestamp','svix-signature'].map(k=>[k,String(headers[k]||'')]));
    if(Object.values(signed).some(v=>!v))return false;
    const result=await fetchImpl(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',...signed},body:raw,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!result.ok)return false;
    return (await result.json()).ok===true;
  }catch{return false;}
}
