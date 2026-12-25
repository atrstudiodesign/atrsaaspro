import { googleAudit, publicFetch, siteUrl } from "./seo.ts";
import { changedFields, estimateImpact, robotsAllowed } from "./seo-monitor-model.mjs";

const labels: Record<string,string> = {
  status:"HTTP", destination:"URL final", title:"Título", canonical:"Canonical", noindex:"Noindex",
  blocked:"Bloqueio por robots.txt", text:"Texto", images:"Imagens", links:"Links", structured:"Dados estruturados",
};
const accept="text/html,application/xhtml+xml,text/plain,application/xml";
const text = (value:string) => value.replace(/<!--[\s\S]*?-->/g,"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
function attr(tag:string,name:string){
  return tag.match(new RegExp("\\s"+name+"\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))","i"))?.slice(1).find(x=>x!==undefined)||"";
}
async function digest(value:string){
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),
    byte=>byte.toString(16).padStart(2,"0")).join("");
}
function hostUrl(value:string, origin:URL){
  try{
    const url=new URL(value,origin);
    url.hash="";
    if(url.origin!==origin.origin||url.search||url.username||url.password||url.href.length>1900)return null;
    return url;
  }catch{return null;}
}
async function collectPage(url:URL,allowed:(url:URL)=>boolean){
  if(!allowed(url))return {blocked:true};
  const r=await publicFetch(url,accept,allowed);
  const html=r.ok && /html/i.test(r.headers.get("content-type")||"")?r.body:"";
  const canonical=[...html.matchAll(/<link\b[^>]*>/gi)].map(x=>x[0]).find(tag=>attr(tag,"rel").toLowerCase().split(/\s+/).includes("canonical"));
  const robots=[...html.matchAll(/<meta\b[^>]*>/gi)].map(x=>x[0]).filter(tag=>/^(robots|googlebot)$/i.test(attr(tag,"name"))).map(tag=>attr(tag,"content"));
  const body=text(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,""));
  const references=(pattern:RegExp,key:string)=>[...html.matchAll(pattern)].map(x=>attr(x[0],key)).filter(Boolean).slice(0,60).map(x=>x.slice(0,260));
  const structured=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(x=>/application\/ld\+json/i.test(attr(" "+x[1],"type"))).map(x=>x[2].trim()).join("\n");
  return {
    blocked:false,status:r.status,destination:r.url,title:text(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").slice(0,200),
    canonical:canonical?attr(canonical,"href").slice(0,1900):"",
    noindex:/(?:^|[\s,;:])(?:noindex|none)(?:$|[\s,;])/i.test([...robots,r.headers.get("x-robots-tag")||""].join(",")),
    text:{hash:await digest(body),words:body?body.split(" ").length:0,excerpt:body.slice(0,280)},
    images:references(/<img\b[^>]*>/gi,"src"),links:references(/<a\b[^>]*>/gi,"href"),structured:structured?await digest(structured):"",
  };
}
function alerts(snapshot:any){
  const alerts=[];
  if(snapshot.blocked)alerts.push("Bloqueada para o coletor pelo robots.txt");
  if(snapshot.noindex)alerts.push("Diretiva noindex");
  if(snapshot.status>=400)alerts.push("Resposta HTTP "+snapshot.status);
  try{
    if(snapshot.canonical&&new URL(snapshot.canonical,snapshot.destination).hostname!==new URL(snapshot.destination).hostname)alerts.push("Canonical aponta para outro domínio");
  }catch{/* Mark only confirmed external canonicals. */}
  return alerts;
}
export function monitorConfig(body:any, domain:string){
  const primary=siteUrl(domain);
  const incoming=Array.isArray(body?.competitors)?body.competitors:[];
  if(incoming.length>3)throw Error("Cadastre no máximo três concorrentes.");
  const competitors=[...new Set<string>(incoming.map((value:unknown)=>siteUrl(value).origin))];
  if(competitors.some(value=>new URL(value).hostname===primary.hostname))throw Error("O domínio do próprio site não pode ser concorrente.");
  const pages=[...new Set<string>((Array.isArray(body?.pages)?body.pages:[]).map((value:string)=>{
    const url=hostUrl(value,primary);
    if(!url)throw Error("Use URLs públicas do domínio cadastrado, sem parâmetros.");
    return url.href;
  }))];
  if(pages.length>8)throw Error("Cadastre no máximo oito URLs prioritárias.");
  const emails=[...new Set<string>((Array.isArray(body?.emails)?body.emails:[]).map((value:unknown)=>String(value).trim().toLowerCase()).filter(Boolean))];
  if(emails.length>5||emails.some(value=>value.length>200||!/^\S+@[^\s@]+\.[^\s@]+$/.test(value)))throw Error("Informe até cinco e-mails válidos.");
  return {competitors,pages,emails,scheduled:body?.scheduled===true};
}
export async function runMonitor(svc:any, site:any, priorityOnly=false){
  const base={site_id:site.id,tenant_id:site.tenant_id,site_domain:site.domain};
  const hour_bucket=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
  let {data:run,error}=await svc.from("seo_monitor_runs").insert({...base,hour_bucket}).select("id").single();
  if(error?.code==="23505"){
    const retry=await svc.from("seo_monitor_runs").update({status:"running",errors:[]})
      .match({...base,hour_bucket}).in("status",["partial","failed"]).select("id").maybeSingle();
    if(retry.error)throw retry.error;
    if(!retry.data)return null;
    run=retry.data;
    error=null;
  }
  if(error)throw error;
  const errors:string[]=[];
  let collected=0;
  const primary=siteUrl(site.domain);
  const config=monitorConfig(site.monitor_config,site.domain);
  const targets=[primary,...(priorityOnly?[]:config.competitors.map(siteUrl))];
  await Promise.all(targets.map(async (origin,index)=>{
    try{
      const sameOrigin=(url:URL)=>Boolean(hostUrl(url.href,origin));
      const robots=await publicFetch(new URL("/robots.txt",origin),accept,sameOrigin);
      if((!robots.ok&&![404,410].includes(robots.status))||(robots.ok&&/^\s*</.test(robots.body)))throw Error("robots.txt indisponível ou inválido.");
      const allowed=(url:URL)=>sameOrigin(url)&&robotsAllowed(robots.ok?robots.body:"",url.pathname);
      const candidates=[origin.href,...(index===0?config.pages:[])];
      if(!priorityOnly&&allowed(new URL("/sitemap.xml",origin))){
        const sitemap=await publicFetch(new URL("/sitemap.xml",origin),accept,allowed).catch(()=>null);
        if(sitemap?.ok&&/<urlset\b/i.test(sitemap.body)){
          candidates.push(...Array.from(sitemap.body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)).slice(0,8).map(m=>m[1].trim()));
        }
      }
      const normalized=candidates.map(value=>hostUrl(value,origin)).filter((u):u is URL=>Boolean(u));
      const urls=[...new Map(normalized.map(url=>[url.href,url])).values()].slice(0,index?4:12);
      for(let start=0;start<urls.length;start+=4){
        await Promise.all(urls.slice(start,start+4).map(async url=>{
          try{
            const snapshot=await collectPage(url,allowed);
            const recent=await svc.from("seo_page_observations").select("snapshot,observed_at").match(base).eq("url",url.href).neq("run_id",run.id).order("observed_at",{ascending:false}).limit(1).maybeSingle();
            if(recent.error)throw recent.error;
            const changed=recent.data&&changedFields(recent.data.snapshot,snapshot).length>0;
            const {error:saveError}=await svc.from("seo_page_observations").upsert({...base,run_id:run.id,url:url.href,
              source:index?origin.origin:"site",snapshot,previous:changed?recent.data.snapshot:null,previous_at:recent.data?.observed_at||null,alerts:alerts(snapshot)},{onConflict:"run_id,url",ignoreDuplicates:true});
            if(saveError)throw saveError;
            collected++;
          }catch(e){errors.push(url.href+": "+String((e as Error).message||"Falha na coleta").slice(0,170));}
        }));
      }
    }catch(e){errors.push(origin.origin+": "+String((e as Error).message||"Falha na coleta").slice(0,170));}
  }));
  const status=collected?(errors.length?"partial":"complete"):"failed";
  const saved=await svc.from("seo_monitor_runs").update({status,errors}).eq("id",run.id);
  if(saved.error)throw saved.error;
  return {status,collected,errors};
}

export async function syncMetrics(svc:any,site:any){
  const result=await googleAudit(svc,site.tenant_id,site,true);
  if(!site.gsc_property||!("property" in result))return {ok:false,message:"Conecte e confirme a propriedade do Search Console deste domínio."};
  const current=await svc.from("seo_sites").select("domain,gsc_property,ga4_property,status").eq("id",site.id).eq("tenant_id",site.tenant_id).single();
  if(current.error||current.data.domain!==site.domain||current.data.gsc_property!==site.gsc_property||current.data.ga4_property!==site.ga4_property||current.data.status!==site.status)return {ok:false,message:"O cadastro foi alterado durante a sincronização."};
  const saved=await svc.from("seo_monitor_metrics").upsert({site_id:site.id,tenant_id:site.tenant_id,site_domain:site.domain,property:site.gsc_property,collected_at:new Date().toISOString(),channels:result.sources});
  if(saved.error)throw saved.error;
  return {ok:Object.values(result.sources).some(source=>source.status==="ok"),message:Object.values(result.sources).filter(source=>source.status!=="ok").map(source=>source.message).join(" · ")};
}
export async function monitorOverview(svc:any,site:any){
  const base={site_id:site.id,tenant_id:site.tenant_id,site_domain:site.domain};
  const [pages,events,runs,tasks,metrics]=await Promise.all([
    svc.rpc("seo_monitor_latest_pages",{target_site:site.id,target_tenant:site.tenant_id,target_domain:site.domain}).select("id,url,source,observed_at,snapshot,previous,previous_at,alerts").order("observed_at",{ascending:false}).limit(240),
    svc.from("seo_page_observations").select("id,url,source,observed_at,snapshot,previous,previous_at,alerts").match(base).not("previous","is",null).gte("observed_at",new Date(Date.now()-95*86400000).toISOString()).order("observed_at",{ascending:false}).limit(240),
    svc.from("seo_monitor_runs").select("status,created_at,errors").match(base).order("created_at",{ascending:false}).limit(5),
    svc.from("seo_monitor_tasks").select("id,title,responsible,done,observation_id,seo_page_observations!inner(site_domain)").eq("site_id",site.id).eq("tenant_id",site.tenant_id).eq("seo_page_observations.site_domain",site.domain).order("created_at",{ascending:false}).limit(100),
    svc.from("seo_monitor_metrics").select("channels,collected_at").match({...base,property:site.gsc_property}).maybeSingle(),
  ]);
  for(const result of [pages,events,runs,tasks,metrics])if(result.error)throw result.error;
  const recent:{id:string;url:string;source:string;observed_at:string;alerts:string[];previous_at?:string;previous?:unknown}[]=pages.data||[];
  const changes:{id:string;url:string;source:string;observed_at:string;fields:string[]}[]=(events.data||[]).map((row:any)=>({...row,fields:row.previous?changedFields(row.previous,row.snapshot):[]}))
    .filter((row:any)=>row.fields.length);
  const channels=Object.fromEntries(["web","image"].map(channel=>{
    const source=metrics.data?.channels?.[channel];
    const assessments=changes.filter((change:any)=>change.source==="site").slice(0,25).map((change:any)=>{
      const from=Date.parse(change.observed_at)-28*86400000,to=Date.parse(change.observed_at)+14*86400000;
      const unstable=changes.filter((candidate:any)=>candidate.id!==change.id&&Date.parse(candidate.observed_at)>=from&&Date.parse(candidate.observed_at)<=to);
      const unresolved=unstable.some((candidate:any)=>candidate.url===change.url);
      const result=!source||source.status!=="ok"?{status:"insufficient",reason:"Sincronize o Search Console."}:
        source.truncated||changes.length===240||unresolved?{status:"insufficient",reason:"Coleta incompleta ou mudanças próximas no mesmo período."}:
        estimateImpact({observation:change,points:source.points,channel,completeThrough:source.completeThrough,unstableUrls:unstable.map((row:any)=>row.url)});
      return {id:change.id,url:change.url,observed_at:change.observed_at,...result};
    });
    return [channel,{daily:source?.daily||[],status:source?.status||"unavailable",message:source?.message,assessments}];
  }));
  return {config:monitorConfig(site.monitor_config,site.domain),recent,changes:changes.map((row:any)=>({...row,fields:row.fields.map((key:string)=>labels[key]||key)})),
    runs:runs.data,tasks:tasks.data,channels,collected_at:metrics.data?.collected_at,history_limited:changes.length===240};
}

export async function sendMonitorUpdate(svc:any,site:any,daily:boolean){
  const config=monitorConfig(site.monitor_config,site.domain);
  if(!config.emails.length)return;
  const key=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("RESEND_FROM_EMAIL");
  if(!key||!from)throw Error("Entrega de e-mail SEO não configurada.");
  const overview=await monitorOverview(svc,site);
  const since=Date.now()-7*86400000;
  const newAlerts=overview.recent.filter(row=>row.source==="site"&&row.alerts.length&&
    Date.parse(row.observed_at)>=Date.now()-3600000&&
    (!row.previous_at||(row.previous&&row.alerts.some((alert:string)=>!alerts(row.previous).includes(alert)))));
  const week=daily&&new Date().getUTCDay()===1;
  const send=async(kind:string,subject:string,lines:string[],suffix:string)=>{
    for(const email of config.emails){
      const recipient=await digest(email);
      const sent=await fetch("https://api.resend.com/emails",{
        method:"POST",signal:AbortSignal.timeout(10000),
        headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json","Idempotency-Key":`seo-${site.id}-${kind}-${suffix}-${recipient}`},
        body:JSON.stringify({from,to:[email],subject,text:[site.domain,...lines,"","https://saas.atrstudio.com.br/app/seo"].join("\n")}),
      });
      if(!sent.ok)throw Error("Falha ao enviar notificação SEO.");
    }
  };
  if(newAlerts.length)await send("alerts",`Alertas SEO · ${site.name}`,
    newAlerts.map(row=>`${row.url} · ${row.alerts.join(", ")}`),new Date().toISOString().slice(0,13));
  if(week)await send("weekly",`Resumo SEO semanal · ${site.name}`,[
    "Mudanças dos últimos sete dias",
    ...overview.changes.filter(row=>row.source==="site"&&Date.parse(row.observed_at)>=since).slice(0,30).map(row=>`${row.url} · ${row.fields.join(", ")}`),
    "",
    "Alertas em aberto",
    ...overview.recent.filter(row=>row.source==="site"&&row.alerts.length).slice(0,30).map(row=>`${row.url} · ${row.alerts.join(", ")}`),
  ],new Date().toISOString().slice(0,10));
}
