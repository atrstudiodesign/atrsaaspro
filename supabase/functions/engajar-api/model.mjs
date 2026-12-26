export const OWNER="tramposshop@gmail.com", OWNER_ID="3137dca3-ea84-4ef8-a78e-f8390800a843", TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
export const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export const email=v=>typeof v==="string"&&v.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(v)&&!v.includes("..");
export const normalized=v=>String(v??"").trim().toLowerCase();
export const domain=v=>typeof v==="string"&&v.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(v);
export function ownerAllowed(u,p,t){return u?.id===OWNER_ID&&!!u.email_confirmed_at&&u.is_anonymous!==true&&normalized(u.email)===OWNER&&(!u.banned_until||Date.parse(u.banned_until)<=Date.now())&&p?.id===OWNER_ID&&p.is_super_admin===true&&normalized(p.email)===OWNER&&p.role!=="client"&&p.tenant_id===TENANT&&(p.active_tenant_id||p.tenant_id)===TENANT&&t?.id===TENANT&&t.status==="active";}
export function allowedLink(v){try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&["atrstudio.com.br","www.atrstudio.com.br","saas.atrstudio.com.br","os.atrstudio.com.br","adegapro.vercel.app","bellapdvpro.vercel.app"].includes(u.hostname)&&!u.hash?u.href:null;}catch{return null;}}
export function template(v){const name=String(v?.name??"").trim(),subject=String(v?.subject??"").trim(),body=String(v?.body??"").trim(),link=v?.link?allowedLink(v.link):null;if(!name||name.length>100||!subject||subject.length>160||/[\r\n]/.test(subject)||!body||body.length>5000||(v?.link&&!link))throw Error("Campos do template inválidos.");for(const x of [subject,body]){if(x.replace(/\{\{(?:nome|empresa)\}\}/g,"").match(/\{\{|\}\}/))throw Error("Variáveis permitidas: {{nome}}, {{empresa}}.");}return {name,subject,body,link};}
export function render(text,e){return String(text).replace(/\{\{(nome|empresa)\}\}/g,(_,k)=>String(k==="nome"?e.name:e.company).replace(/[\r\n]/g," "));}
export const escapeHtml=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function makeMessage(e,m,a,s,base){
 const opt=base+"?action=optout&token="+e.token, click=a.tracking_consent&&a.link?base+"?action=click&token="+a.token:a.link;
 const open=a.tracking_consent?base+"?action=open&token="+a.token:null;
 const msg=render(s.body,e),subject=render(s.subject,e);
 const footer="ATR Studio · Para deixar de receber estas mensagens: "+opt;
 return {from:m.sender_name+" <"+m.sender+">",to:[e.email],reply_to:"engajar-"+e.token+"@"+m.inbound_domain,subject,text:msg+(click?"\n\n"+click:"")+"\n\n"+footer,html:"<p>"+escapeHtml(msg).replace(/\n/g,"<br>")+"</p>"+(click?'<p><a href="'+escapeHtml(click)+'">Conheça a ATR Studio</a></p>':"")+'<p>ATR Studio · <a href="'+escapeHtml(opt)+'">Cancelar recebimento</a></p>'+(open?'<img src="'+escapeHtml(open)+'" width="1" height="1" alt="">':""),headers:{"List-Unsubscribe":"<"+opt+">","List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}};
}
export function extractAddress(v){const match=String(v??"").trim().match(/<([^<>]+)>$/);return normalized(match?match[1]:v);}
export function signalType(type){return {"email.delivered":"delivered","email.bounced":"bounced","email.complained":"complaint","email.suppressed":"bounced"}[type]||null;}
export async function verifyWebhook(raw,headers,secret,now=Date.now()){
 try{const id=headers.get("svix-id"),ts=headers.get("svix-timestamp"),sigs=headers.get("svix-signature");if(!id||id.length>200||!/^\d{10}$/.test(ts||"")||Math.abs(now/1000-Number(ts))>300||!sigs||!secret.startsWith("whsec_"))return false;
 const key=await crypto.subtle.importKey("raw",Uint8Array.from(atob(secret.slice(6)),c=>c.charCodeAt(0)),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const msg=new TextEncoder().encode(id+"."+ts+"."+raw);
 for(const sig of sigs.split(/\s+/)){if(sig.startsWith("v1,")&&await crypto.subtle.verify("HMAC",key,Uint8Array.from(atob(sig.slice(3)),c=>c.charCodeAt(0)),msg))return true;}return false;}catch{return false;}
}
