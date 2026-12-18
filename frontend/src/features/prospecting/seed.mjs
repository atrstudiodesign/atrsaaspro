const version="atr-studio-2026-12-17-v1";
const err=()=>{throw new Error("Use o dados-iniciais.json do pacote de prospecção.");};
const text=v=>typeof v==="string"?v.trim():"";
const ids=(rows,kind,fn)=>rows.map((row,i)=>({id:kind+"-"+(i+1),...fn(row)}));
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v);
const nullableDate=v=>validDate(text(v))?text(v):null;
const number=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
const day=v=>nullableDate(v);
export function normalizeProspectingSeed(raw){
 const s=raw?.settings;
 if(!s||s.baselineDate!=="2026-12-17"||s.sprintStart!=="2026-12-18"||s.sprintEnd!=="2026-12-24"||s.baselineFollowers!==304||s.goalTarget!==5)err();
 for(const k of ["leads","posts","metrics","scheduledPosts","sprintDays"]){
  if(!Array.isArray(raw[k])||!raw[k].every(v=>v&&typeof v==="object"&&!Array.isArray(v)))err();
 }
 if(raw.leads.length!==9||raw.posts.length!==10||raw.metrics.length!==1||raw.scheduledPosts.length!==4||raw.sprintDays.length!==7)err();
 const baseline={id:"baseline-2026-12-17",instagram:"@atrstudioof",date:s.baselineDate,
   followers:s.baselineFollowers,following:976,views30:737,followerShare:87.5,
   reelViewsMin:3,reelViewsMax:10,olderReelViewsMin:42,olderReelViewsMax:216,
   whatsapp:"(11) 93902-6928"};
 const examples=[
  {id:"bella",name:"Bella PDV Pro",price:"R$ 39,90/mês com fidelidade",benefits:"30 dias grátis",url:"https://bellapdvpro.vercel.app"},
  {id:"adega",name:"AdegaPro",price:"R$ 149/mês",benefits:"30 dias grátis",url:"https://adegapro.vercel.app"},
  {id:"atr-os",name:"ATR OS",price:"A partir de R$ 29,90/mês",url:"https://os.atrstudio.com.br"},
  {id:"atr-saas",name:"ATR SaaS Pro",price:"R$ 99/mês",url:"https://saas.atrstudio.com.br"},
  {id:"sites",name:"Sites",url:"https://atrstudio.com.br"}
 ];
 const records={
  baseline:[baseline],
  goals:[{id:"goal-2026-12-18",from:s.sprintStart,to:s.sprintEnd,combined:s.goalTarget}],
  leads:ids(raw.leads,"lead",r=>({name:text(r.name),instagram:text(r.handle),niche:text(r.niche),product:text(r.product),stage:text(r.stage),nextAction:text(r.nextAction),date:day(r.nextDate),notes:text(r.notes)})),
  posts:ids(raw.posts,"post",r=>({title:text(r.title),url:text(r.url),date:day(r.date),views:number(r.views),likes:number(r.likes),comments:number(r.comments),approx:true})),
  schedules:ids(raw.scheduledPosts,"schedule",r=>({title:text(r.title),date:day(r.date),time:text(r.time),niche:text(r.niche),product:text(r.product),caption:text(r.caption),status:text(r.status),format:"reel"})),
  tasks:[],
  scripts:ids(Array.isArray(raw.scripts)?raw.scripts:[],"script",r=>({niche:text(r?.niche),title:text(r?.title),message:text(r?.message)})),
  sprint:ids(raw.sprintDays,"sprint",r=>({date:day(r.date),title:text(r.title),niche:text(r.niche),done:false,notes:text(r.plan)})),
  metrics:raw.metrics.map(r=>({id:"metric-"+day(r.date),date:day(r.date),followers:number(r.followers),views:number(r.views),comments:number(r.comments),dmSent:number(r.dmsSent),dmReplied:number(r.dmsReplied),euQuero:number(r.euQuero),leads:number(r.newLeads),notes:text(r.notes)})),
  products:examples,
 };
 const invalid=records.leads.some(r=>!r.name||!r.instagram||!r.stage)||records.posts.some(r=>!r.title||!r.date)||records.schedules.some(r=>!r.title||!r.date||!r.time)||records.sprint.some(r=>!r.date||!r.title)||records.metrics.some(r=>!r.date||r.followers==null);
 if(invalid)err();
 return {action:"seed",version,records};
}
