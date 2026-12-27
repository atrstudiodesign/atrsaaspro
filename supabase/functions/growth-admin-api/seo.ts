// Bounded public HTTP checks. Never fetch private IPs or forward user credentials.
export function siteUrl(value: unknown): URL {
 const text=String(value||'').trim();
 const u=new URL(/^https?:\/\//i.test(text)?text:'https://'+text);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||u.search||u.hash)throw new Error('Informe um domínio público HTTP/HTTPS, sem porta, credenciais ou parâmetros.');
 if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(u.hostname)||/\.(local|internal|localhost|test|invalid)$/i.test(u.hostname))throw new Error('Domínio público inválido.');
 return u;
}
export function publicV4(ip:string):boolean {
 const p=ip.split('.').map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))return false;
 const [a,b]=p;return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===2)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51)||a===203&&b===0);
}
export async function assertPublic(host:string){
 // DNS-over-HTTPS works in Edge sandboxes without raw UDP DNS access.
 const resolve=async(type:string)=>{const r=await fetch('https://dns.google/resolve?name='+encodeURIComponent(host)+'&type='+type,{signal:AbortSignal.timeout(5000)});if(!r.ok)throw new Error('Não foi possível validar o DNS público.');const d=await r.json();if(d.Status!==0)throw new Error('O domínio não tem DNS público válido.');return (d.Answer||[]).filter((x:any)=>x.type===(type==='A'?1:28)).map((x:any)=>String(x.data));};
 const [ips,v6]=await Promise.all([resolve('A'),resolve('AAAA')]);
 if(!ips.length||ips.some((ip:string)=>!publicV4(ip)))throw new Error('O domínio não resolve exclusivamente para endereços públicos IPv4.');
 if(v6.some((ip:string)=>!/^2[0-9a-f]{3}:/i.test(ip)))throw new Error('Endereço IPv6 não público.');
}
export async function publicFetch(value:URL, accept='text/html,application/xhtml+xml,text/plain,application/xml', allowRedirect?:(url:URL)=>boolean){
 let u=value;
 for(let i=0;i<5;i++){
  siteUrl(u.href);await assertPublic(u.hostname);
  const r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(7000),headers:{Accept:accept,'User-Agent':'ATRStudioSEO/1.0'}});
  if([301,302,303,307,308].includes(r.status)){
   const loc=r.headers.get('location');await r.body?.cancel();if(!loc)throw new Error('Redirecionamento sem destino.');u=new URL(loc,u);if(allowRedirect&&!allowRedirect(u))throw new Error('Destino fora do escopo da coleta.');continue;
  }
  const reader=r.body?.getReader();let bytes=0,body='';const decoder=new TextDecoder();
  try{if(reader)while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.length;if(bytes>1500000)throw new Error('Página excede o limite de 1,5 MB.');body+=decoder.decode(chunk.value,{stream:true});}body+=decoder.decode();}finally{await reader?.cancel().catch(()=>{});}
  return {status:r.status,ok:r.ok,url:u.href,headers:r.headers,body};
 }
 throw new Error('Limite de redirecionamentos excedido.');
}
const attrs=(tag:string)=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]??m[4]??'']));
const plain=(v:string)=>v.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
export function htmlChecks(html:string,finalUrl:string,headers:Headers,status:number){
 const metas=[...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>attrs(m[0]));
 const title=plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'');
 const description=metas.find(m=>m.name?.toLowerCase()==='description')?.content||'';
 const canonical=[...html.matchAll(/<link\b[^>]*>/gi)].map(m=>attrs(m[0])).find(m=>m.rel?.toLowerCase().split(/\s+/).includes('canonical'))?.href||'';
 const robots=metas.filter(m=>['robots','googlebot'].includes(m.name?.toLowerCase())).map(m=>m.content).join(', ')+', '+(headers.get('x-robots-tag')||'');
 const renderedShell=/<(?:div|main)[^>]*id=["'](?:root|app|__next)["'][^>]*>\s*<\//i.test(html);
 const h1=[...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m=>plain(m[1]));
 const check=(id:string,label:string,pass:boolean,detail:string,skip=false)=>({id,label,status:skip?'not_tested':pass?'pass':'fail',detail});
 let canonicalValid=false;try{canonicalValid=!!canonical&&new URL(canonical,finalUrl).protocol==='https:';}catch{}
 return [
 check('http','Resposta HTTP',status>=200&&status<300,'HTTP '+status),
 check('https','HTTPS',new URL(finalUrl).protocol==='https:',finalUrl),
 check('title','Título da página',title.length>=10&&title.length<=65,title||'Título ausente no HTML recebido.'),
 check('description','Descrição',description.length>=50&&description.length<=170,description||'Descrição ausente no HTML recebido.'),
 check('canonical','URL canônica',canonicalValid,canonical||'Canônica ausente.'),
 check('robots','Diretiva de indexação',!/(?:^|[\s,;])(?:noindex|none)(?:[\s,;]|$)/i.test(robots),robots.replace(/^,\s*/,'')||'Sem noindex no HTML ou cabeçalho. Não comprova indexação.'),
 check('h1','Título H1',h1.length===1,h1.length?'Encontrados '+h1.length+' H1: '+h1.join(' | '):renderedShell?'Conteúdo renderizado por JavaScript: H1 não verificado.':'H1 ausente no HTML recebido.',renderedShell&&!h1.length),
 check('viewport','Viewport mobile',metas.some(m=>m.name?.toLowerCase()==='viewport'&&m.content?.includes('width=device-width')),'Verificação da meta viewport no HTML recebido.')
 ];
}
export async function technicalAudit(domain:string){
 const target=siteUrl(domain),page=await publicFetch(target);
 if(!page.headers.get('content-type')?.includes('text/html'))throw new Error('O domínio não retornou HTML. HTTP '+page.status);
 const checks=htmlChecks(page.body,page.url,page.headers,page.status);
 const origin=new URL(page.url).origin;
 const auxiliary=await Promise.allSettled([publicFetch(new URL('/robots.txt',origin)),publicFetch(new URL('/sitemap.xml',origin))]);
 const robots=auxiliary[0],sitemap=auxiliary[1];
 const r=robots.status==='fulfilled'?robots.value:null,s=sitemap.status==='fulfilled'?sitemap.value:null;
 checks.push({id:'robots_file',label:'Arquivo robots.txt',status:r?.ok&&!/^\s*</.test(r.body)?'pass':'fail',detail:r?'HTTP '+r.status:'Não foi possível consultar robots.txt.'});
 checks.push({id:'sitemap',label:'Sitemap XML',status:s?.ok&&/<(?:[\w-]+:)?(?:urlset|sitemapindex)\b/i.test(s.body)?'pass':'fail',detail:s?'HTTP '+s.status+' · URLs declaradas não equivalem a páginas indexadas.':'Não foi possível consultar sitemap.xml.'});
 const tested=checks.filter(c=>c.status!=='not_tested'),score=Math.round(tested.filter(c=>c.status==='pass').length/tested.length*100);
 return {version:1,status:'complete',checked_at:new Date().toISOString(),url:page.url,pages_checked:1,score,checks,issues:checks.filter(c=>c.status==='fail').map(c=>({title:c.label,detail:c.detail})),scope:'Auditoria técnica da URL cadastrada e arquivos robots/sitemap. Não executa JavaScript, não mede Core Web Vitals e não comprova indexação no Google.'};
}
export function editableSite(body:any){
 const out:Record<string,unknown>={};
 for(const key of ['name','domain','status','gsc_property','ga4_property','client_id','target_keywords'])if(Object.prototype.hasOwnProperty.call(body||{},key))out[key]=body[key];
 if('name'in out){out.name=String(out.name||'').trim().slice(0,200);if(!out.name)throw new Error('Nome obrigatório.');}
 if('domain'in out)out.domain=siteUrl(out.domain).href;
 if('status'in out&&!['active','paused'].includes(String(out.status)))throw new Error('Status inválido.');
 if('ga4_property'in out){out.ga4_property=String(out.ga4_property||'').replace(/^properties\//,'').trim();if(out.ga4_property&&!/^\d{1,20}$/.test(String(out.ga4_property)))throw new Error('GA4 deve ser um ID numérico.');}
 if('gsc_property'in out){const p=String(out.gsc_property||'').trim();if(p){if(p.startsWith('sc-domain:'))siteUrl(p.slice(10));else siteUrl(p);}out.gsc_property=p;}
 if('target_keywords'in out){if(!Array.isArray(out.target_keywords))throw new Error('Palavras-chave inválidas.');out.target_keywords=(out.target_keywords as unknown[]).map(x=>String(x).trim().slice(0,150)).filter(Boolean).slice(0,100);}
 if('client_id' in out)out.client_id=out.client_id||null;
 return out;
}
import { centralSite, centralOs, ATR_EVENTS, OS_EVENTS, OS_START, OS_STREAM, parseEventReport } from "./acquisition-model.mjs";

import { exactWebStream, buildLiveVisitorReport, liveRequest } from "./live-visitors-model.mjs";
export async function googleAudit(svc:any,tenant:string,site:any,monitor:boolean|"os-realtime"|"live-visitors"=false){
 const checked_at=new Date().toISOString(),target=siteUrl(site.domain),host=target.hostname;
 const {data:integ}=await svc.from('tenant_integrations').select('status,secret_refs').eq('tenant_id',tenant).eq('provider','google').maybeSingle();
 const pending=(message:string)=>monitor==="live-visitors"?{checked_at,sources:{live:{status:"needs_connection",message}}}:monitor&&centralOs(tenant,site)?{checked_at,property:site.gsc_property,sources:{events:{status:"needs_connection",message}}}:({checked_at,sources:{search_console:{status:'needs_connection',message},analytics:{status:'needs_connection',message},indexation:{status:'needs_connection',message}}});
 if(integ?.status!=='connected'||!integ.secret_refs?.refresh_token)return pending('Conecte a Conta Google desta empresa com autorização offline.');
 const {data:platform}=await svc.from('platform_integrations').select('config,secret_refs').eq('provider','google_oauth').maybeSingle();
 async function secret(name:string){const {data,error}=await svc.rpc('read_integration_secret',{secret_name:name});if(error)throw error;return String(data||'');}
 const clientId=platform?.config?.client_id,clientSecret=platform?.secret_refs?.client_secret?await secret(platform.secret_refs.client_secret):'';
 if(!clientId||!clientSecret)return pending('Credenciais OAuth da plataforma indisponíveis.');
 const refreshed=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(7000),headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:await secret(integ.secret_refs.refresh_token),grant_type:'refresh_token'})});
 const tk=await refreshed.json();if(!refreshed.ok||!tk.access_token)return pending('Autorização Google expirada ou revogada. Reconecte a Conta Google.');
 async function call(url:string,body:any){const r=await fetch(url,{method:'POST',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+tk.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(String(data?.error?.message||'Falha Google HTTP '+r.status).slice(0,300));return data;}
 const end=new Date(Date.now()-3*86400000).toISOString().slice(0,10),start=new Date(Date.now()-32*86400000).toISOString().slice(0,10);
 const sources:Record<string,any>={};
 const property=String(site.gsc_property||''),ga4=String(site.ga4_property||'').replace(/^properties\//,'');
 let propertyMatches=false;
 try{propertyMatches=property.startsWith('sc-domain:')?(host===property.slice(10)||host.endsWith('.'+property.slice(10))):target.href.startsWith(new URL(property).href);}catch{}
 const safe=async(name:string,run:()=>Promise<any>)=>{try{sources[name]={status:'ok',...await run()};}catch(e){sources[name]={status:'error',message:(e as Error).message};}};
 const jobs:Promise<void>[]=[];
 if(monitor==="live-visitors"){
  if(!/^\d+$/.test(ga4))return pending("Propriedade GA4 não confirmada.");
  await safe("live",async()=>{
   // Realtime does not support hostName. Resolve a unique web stream by exact configured URL.
   // Stream identities verified in the owner Google Analytics console, 27/12/2026.
   // Realtime has no hostName field. Never fall back to a property-wide report.
   const verified:Record<string,{property:string,stream:string}>={"atrstudio.com.br":{property:"516065546",stream:"13123853178"},"os.atrstudio.com.br":{property:"554686218",stream:"15792839477"},"saas.atrstudio.com.br":{property:"554571461",stream:"15786051731"},"bellapdvpro.vercel.app":{property:"559971682",stream:"16174134457"}};
   let stream=verified[host]?.property===ga4?verified[host].stream:null;
   if(!stream){
    const response=await fetch("https://analyticsadmin.googleapis.com/v1beta/properties/"+ga4+"/dataStreams?pageSize=200",{signal:AbortSignal.timeout(7000),headers:{Authorization:"Bearer "+tk.access_token}});
    if(!response.ok)return {status:"needs_connection",reason:"stream_admin_http_"+response.status};
    stream=exactWebStream(await response.json(),host,centralOs(tenant,site)?OS_STREAM:null);
   }
   if(!stream)return {status:"needs_connection",reason:"no_verified_stream"};
   const endpoint="https://analyticsdata.googleapis.com/v1beta/properties/"+ga4+":runRealtimeReport";
   const reports=await Promise.allSettled([
    call(endpoint,liveRequest(stream,[])),call(endpoint,liveRequest(stream,["countryId","country"])),call(endpoint,liveRequest(stream,["countryId","country","city"]))
   ]);
   const errors=reports.map((r,i)=>r.status==="rejected"?{report:i,kind:/permission|forbidden|access|authorized/i.test(String(r.reason))?"permission":/quota|resource exhausted|rate limit/i.test(String(r.reason))?"quota":/dimension|metric|invalid argument/i.test(String(r.reason))?"schema":"other"}:null).filter(Boolean);
   if(errors.length){console.warn("ATR_LIVE_SOURCE "+JSON.stringify({host,errors}));return {status:errors.some(e=>e?.kind==="permission")?"needs_connection":"error",reason:errors.some(e=>e?.kind==="permission")?"ga4_permission":errors.some(e=>e?.kind==="quota")?"ga4_quota":"ga4_report_failed"};}
   const [total,countries,cities]=reports.map(r=>r.status==="fulfilled"?r.value:null);
   const data=buildLiveVisitorReport(total,countries,cities);
   if(!data)console.warn("ATR_LIVE_SHAPE "+JSON.stringify({host,shapes:[total,countries,cities].map(r=>({kind:r?.kind,dimensionHeaders:r?.dimensionHeaders?.map((h:any)=>h.name),metricHeaders:r?.metricHeaders?.map((h:any)=>h.name),rowCount:r?.rowCount,rows:r?.rows?.length,threshold:r?.metadata?.subjectToThresholding}))}));
   return data?{status:"ok",property:ga4,stream,window_minutes:30,...data}:{status:"pending",reason:"unconfirmed_aggregates"};
  });
  return {checked_at:new Date().toISOString(),property,sources};
 }

 // ATR OS is an independent GA4 source. Only filtered event aggregates, no identities/CRM/revenue.
 if(monitor==="os-realtime"&&!centralOs(tenant,site))return pending("Propriedade ATR OS inválida.");
 if(monitor&&centralOs(tenant,site)){
  const endOs=new Date().toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"});
  const startOs=new Date(Math.max(Date.parse(OS_START),Date.parse(endOs)-29*86400000)).toISOString().slice(0,10);
  const endpoint="https://analyticsdata.googleapis.com/v1beta/properties/"+ga4+":runReport";
  const hostFilter={filter:{fieldName:"hostName",stringFilter:{matchType:"EXACT",value:host,caseSensitive:false}}};
  if(monitor==="os-realtime"){
   await safe("events",async()=>{
    const report=await call("https://analyticsdata.googleapis.com/v1beta/properties/"+ga4+":runRealtimeReport",{
     dimensions:[{name:"eventName"}],metrics:[{name:"eventCount"}],
     minuteRanges:[{startMinutesAgo:29,endMinutesAgo:0}],dimensionFilter:{andGroup:{expressions:[
      {filter:{fieldName:"streamId",stringFilter:{matchType:"EXACT",value:OS_STREAM}}},
      {filter:{fieldName:"eventName",inListFilter:{values:OS_EVENTS,caseSensitive:true}}}
     ]}}
    });
    const counts=parseEventReport(report,OS_EVENTS);
    return {status:counts?"ok":"pending",property:ga4,stream:OS_STREAM,counts,window_minutes:30};
   });
   return {checked_at,property,sources};
  }
  await safe("events",async()=>{
   const report=await call(endpoint,{dateRanges:[{startDate:startOs,endDate:endOs}],dimensions:[{name:"eventName"}],metrics:[{name:"eventCount"}],dimensionFilter:{andGroup:{expressions:[hostFilter,{filter:{fieldName:"eventName",inListFilter:{values:OS_EVENTS,caseSensitive:true}}}]}}});
   const counts=parseEventReport(report,OS_EVENTS);
   return {status:counts?"ok":"pending",property:ga4,host,period:{start:startOs,end:endOs},counts};
  });
  return {checked_at,property,sources};
 }
 if(property&&propertyMatches){
  if(monitor){
   const begin=new Date(Date.now()-92*86400000).toISOString().slice(0,10);
   const filter={dimension:'page',operator:'includingRegex',expression:'^https?://'+host.replaceAll('.','[.]')+'(?:/|$)'};
   const endpoint='https://searchconsole.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query';
   for(const channel of ['web','image']){
    jobs.push(safe(channel,async()=>{
     const args={startDate:begin,endDate:end,type:channel,dataState:'final',dimensionFilterGroups:[{filters:[filter]}]};
     const [days,pages]=await Promise.all([
      call(endpoint,{...args,dimensions:['date'],rowLimit:100}),
      call(endpoint,{...args,dimensions:['date','page'],rowLimit:25000})
     ]);
     const points=(pages.rows||[]).map((r:any)=>({channel,date:r.keys[0],url:r.keys[1],clicks:r.clicks}));
     const daily=(days.rows||[]).map((r:any)=>({date:r.keys[0],clicks:r.clicks,impressions:r.impressions,position:r.position}));
     return {daily,points,truncated:points.length===25000,completeThrough:daily.at(-1)?.date||null};
    }));
   }
   if(centralSite(tenant,site)){
    const endpoint="https://analyticsdata.googleapis.com/v1beta/properties/"+ga4+":runReport";
    const hostFilter={filter:{fieldName:"hostName",stringFilter:{matchType:"EXACT",value:host,caseSensitive:false}}};
    const range=[{startDate:start,endDate:end}];
    jobs.push(safe("analytics",async()=>{
      const report=await call(endpoint,{dateRanges:range,dimensionFilter:hostFilter,metrics:[{name:"activeUsers"},{name:"sessions"},{name:"screenPageViews"}]});
      const v=report.rows?.[0]?.metricValues;
      if(!v||v.length!==3||v.some((m:any)=>!/^\d+$/.test(String(m.value))))throw Error("Métricas GA4 sem evidência suficiente.");
      return {property:ga4,host,period:{start,end},users:Number(v[0].value),sessions:Number(v[1].value),views:Number(v[2].value)};
    }));
    jobs.push(safe("events",async()=>{
      const report=await call(endpoint,{dateRanges:range,dimensions:[{name:"eventName"}],metrics:[{name:"eventCount"}],dimensionFilter:{andGroup:{expressions:[hostFilter,{filter:{fieldName:"eventName",inListFilter:{values:ATR_EVENTS,caseSensitive:true}}}]}}});
      const counts=parseEventReport(report);if(!counts)throw Error("Eventos GA4 não confirmados.");
      return {property:ga4,host,period:{start,end},counts};
    }));
    jobs.push(safe("indexation",async()=>{
      const result=await call("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",{inspectionUrl:target.href,siteUrl:property,languageCode:"pt-BR"});
      const r=result.inspectionResult?.indexStatusResult;
      if(!r)throw Error("Indexação não confirmada pelo Google.");
      return {url:target.href,verdict:r.verdict,last_crawl:r.lastCrawlTime};
    }));
   }
   await Promise.all(jobs);
   return {checked_at,property,sources};
  }
  jobs.push(safe('search_console',async()=>{
   const filter={dimension:'page',operator:'includingRegex',expression:'^https?://'+host.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:/|$)'};
   const endpoint='https://searchconsole.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query';
   const [summary,keywords]=await Promise.all([call(endpoint,{startDate:start,endDate:end,dimensionFilterGroups:[{filters:[filter]}],rowLimit:1}),call(endpoint,{startDate:start,endDate:end,dimensions:['query'],dimensionFilterGroups:[{filters:[filter]}],rowLimit:20})]);
   const row=summary.rows?.[0]||{};
   return {property,host,period:{start,end},clicks:row.clicks||0,impressions:row.impressions||0,ctr:row.ctr||0,position:row.position||0,keywords:(keywords.rows||[]).map((x:any)=>({query:x.keys?.[0],clicks:x.clicks,impressions:x.impressions,position:x.position}))};
  }));
  jobs.push(safe('indexation',async()=>{const result=await call('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',{inspectionUrl:target.href,siteUrl:property,languageCode:'pt-BR'});const r=result.inspectionResult?.indexStatusResult;if(!r)throw new Error('Google não retornou o status de indexação.');return {url:target.href,verdict:r.verdict,coverage:r.coverageState,robots:r.robotsTxtState,indexing:r.indexingState,last_crawl:r.lastCrawlTime,google_canonical:r.googleCanonical,inspection_link:result.inspectionResult?.inspectionResultLink};}));
 }else {const s={status:'needs_property',message:property?'A propriedade GSC não abrange o domínio cadastrado.':'Selecione uma propriedade Search Console.'};sources.search_console=s;sources.indexation=s;}
 if(ga4)jobs.push(safe('analytics',async()=>{
  if(!/^\d+$/.test(ga4))throw new Error('ID GA4 inválido.');
  const r=await call('https://analyticsdata.googleapis.com/v1beta/properties/'+ga4+':runReport',{dateRanges:[{startDate:start,endDate:end}],dimensionFilter:{filter:{fieldName:'hostName',stringFilter:{matchType:'EXACT',value:host,caseSensitive:false}}},metrics:[{name:'activeUsers'},{name:'sessions'},{name:'screenPageViews'},{name:'keyEvents'}]});
  const v=r.rows?.[0]?.metricValues||[];return {property:ga4,host,period:{start,end},users:Number(v[0]?.value||0),sessions:Number(v[1]?.value||0),views:Number(v[2]?.value||0),conversions:Number(v[3]?.value||0)};
 }));else sources.analytics={status:'needs_property',message:'Selecione uma propriedade GA4.'};
 await Promise.all(jobs);
 return {checked_at,host,period:{start,end},sources};
}
