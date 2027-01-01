import {moveDay} from "../finance-overview/model.mjs";
const calendar=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});
const date=v=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}/.test(v))return null;if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;const timestamp=Date.parse(v);return Number.isFinite(timestamp)?calendar.format(new Date(timestamp)):null;};
const ready=(sources,key)=>sources[key]?.state==="ready"&&Array.isArray(sources[key]?.data)?sources[key].data:null;
const within=(r,field,period)=>{const day=date(r[field]);return period&&day&&day>=period.start&&day<=period.end};
const completed=r=>["done","concluido","completed"].includes(String(r.status||"").toLowerCase());
const dayMs=864e5;
const validDate=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value.slice(0,4)!=="0000"&&Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
export function customPeriod(start,end){
 if(!validDate(start)||!validDate(end)||start>end)return null;
 return {start,end};
}
export function previousPeriod(period){
 const n=Math.round((Date.parse(period.end)-Date.parse(period.start))/dayMs)+1;
 return customPeriod(moveDay(period.start,-n),moveDay(period.start,-1));
}
export function periodGranularity(period){
 const days=(Date.parse(period.end)-Date.parse(period.start))/dayMs+1;
 return days<=366?"day":days<=3653?"month":"year";
}
const bucketKey=(date,grain)=>grain==="day"?date:grain==="month"?date.slice(0,7):date.slice(0,4);
// Full-period totals never truncate. Long ranges group the chart by calendar month/year.
export function periodSeries(rows,field,period,reduce){
 if(rows===null)return null;
 const grain=periodGranularity(period), groups=new Map();
 if(grain==="day"){
  const n=(Date.parse(period.end)-Date.parse(period.start))/dayMs+1;
  for(let i=0;i<n;i++)groups.set(moveDay(period.start,i),[]);
 } else if(grain==="month"){
  let year=Number(period.start.slice(0,4)),month=Number(period.start.slice(5,7));
  for(;;){const key=String(year).padStart(4,"0")+"-"+String(month).padStart(2,"0");groups.set(key,[]);if(key===period.end.slice(0,7))break;if(++month===13){month=1;year++;}}
 } else {
  // Very long ranges: only observed years, to avoid creating thousands of empty chart points.
  for(const row of rows)groups.set(bucketKey(date(row[field]),grain),[]);
 }
 for(const row of rows){const key=bucketKey(date(row[field]),grain);groups.get(key)?.push(row);}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=>({date,...reduce(items)}));
}

const sum=rows=>rows.reduce((a,r)=>a+Math.round(Number(r.amount)*100),0)/100;
const validMoney=rows=>rows.every(r=>r.amount!==null&&r.amount!==""&&Number.isFinite(Number(r.amount))&&Number(r.amount)>=0&&(!r.currency||r.currency==="BRL"));
const completeDates=(rows,field)=>rows.every(r=>date(r[field])!==null);
const labels={done:"Concluídas",concluido:"Concluídas",completed:"Concluídas",doing:"Em andamento",in_progress:"Em andamento",open:"Abertas",todo:"Abertas",pending:"Pendentes",blocked:"Bloqueadas"};
const grp=r=>completed(r)?"Concluídas":labels[String(r.status||"").toLowerCase()]||"Outras";
const pct=(a,b)=>b>0?100*a/b:null;
function aggregate(rows,key,field){if(rows===null)return null;const m=new Map();for(const row of rows){const k=key(row);m.set(k,(m.get(k)||0)+(field?field(row):1));}return [...m].map(([name,value])=>({name,value}));}
export function executiveModel(sources,period,client="all",project="all",taskStatus="all"){
 const clients=ready(sources,"clients"),projects=ready(sources,"projects"),tasks=ready(sources,"tasks"),proposals=ready(sources,"proposals"),finance=ready(sources,"finance");
 const prev=previousPeriod(period), projectById=new Map((projects||[]).map(x=>[x.id,x]));
 const projectClient=r=>r.client_id||projectById.get(r.project_id)?.client_id||null;
 const scoped=(rows,kind)=>rows===null?null:rows.filter(r=>(client==="all"|| (kind==="projects"?r.client_id:projectClient(r))===client)&&(project==="all"||(kind==="projects"?r.id:r.project_id)===project));
 const projectScope=scoped(projects,"projects"),taskScope=scoped(tasks,"tasks")?.filter(r=>taskStatus==="all"||grp(r)===taskStatus)??null;
 const proposalScope=scoped(proposals,"proposals"),moneyScope=scoped(finance,"finance");
 const window=(rows,field,when)=>when&&rows!==null&&completeDates(rows,field)?rows.filter(r=>within(r,field,when)):null;
 const projectNow=window(projectScope,"created_at",period),projectPrev=window(projectScope,"created_at",prev);
 const taskNow=window(taskScope,"created_at",period),taskPrev=window(taskScope,"created_at",prev);
 const proposalNow=window(proposalScope,"created_at",period),proposalPrev=window(proposalScope,"created_at",prev);
 // Finance measures due-date ledger settlement only, never incoming cash or payment date.
 const ledger=moneyScope===null?null:moneyScope.filter(r=>r.kind==="receber");
 const moneyNow=window(ledger,"due_date",period), moneyPrev=window(ledger,"due_date",prev);
 const paid=rows=>rows!==null&&validMoney(rows)?sum(rows.filter(r=>r.status==="pago")):null;
 const count=rows=>rows===null?null:rows.length;
 const done=rows=>rows===null?null:rows.filter(completed).length;
 const metrics=[
 {key:"paid",label:"Recebíveis liquidados",value:paid(moneyNow),previous:paid(moneyPrev),money:true,source:"Financeiro · vencimento"},
 {key:"projects",label:"Novos projetos",value:count(projectNow),previous:count(projectPrev),source:"Projetos · criação"},
 {key:"tasks",label:"Tarefas cadastradas",value:count(taskNow),previous:count(taskPrev),source:"Tarefas · criação"},
 {key:"proposals",label:"Novas propostas",value:count(proposalNow),previous:count(proposalPrev),source:"Comercial · criação"},
 {key:"rate",label:"Taxa de conclusão",value:taskNow===null?null:pct(done(taskNow),taskNow.length),previous:taskPrev===null?null:pct(done(taskPrev),taskPrev.length),percent:true,source:"Tarefas · coorte de criação"}
 ];
 const countDays=(rows,field)=>periodSeries(rows,field,period,items=>({total:items.length,done:items.filter(completed).length}));
 const taskDays=countDays(taskNow,"created_at");
 const projectLabel=r=>projectById.get(r.project_id)?.name||"Sem projeto identificado";
 const taskMix=aggregate(taskNow,grp);
 const byProject=taskNow===null||projects===null?null:[...new Set(taskNow.map(r=>r.project_id||""))].map(id=>{
  const rows=taskNow.filter(r=>(r.project_id||"")===id),closed=done(rows);
  return {name:projectLabel(rows[0]),id,total:rows.length,done:closed,open:rows.length-closed,rate:pct(closed,rows.length)};
 }).sort((a,b)=>b.total-a.total||String(a.name).localeCompare(String(b.name)));
 const series={projects:countDays(projectNow,"created_at"),tasks:taskDays,proposals:countDays(proposalNow,"created_at"),paid:moneyNow===null||!validMoney(moneyNow)?null:periodSeries(moneyNow,"due_date",period,items=>({total:paid(items)})),rate:taskDays?.map(x=>({...x,total:pct(x.done,x.total)}))??null};
 return {granularity:periodGranularity(period),clients,projects:projects?.filter(p=>client==="all"||p.client_id===client)??null,metrics,taskDays,taskMix,byProject,series,taskStatuses:[...new Set((tasks||[]).map(grp))],sourceCount:[clients,projects,tasks,proposals,finance].filter(x=>x!==null).length};
}
