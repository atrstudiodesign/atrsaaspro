import {CRM_STAGES,OPEN_STAGES} from "../crm-overview/model.mjs";
import {moveDay} from "../finance-overview/model.mjs";
export const REFERENCE_GROUPS=[
 ["Principal",["dashboard","clientes","crm","projetos","financeiro"]],
 ["Crescimento",["campanhas","seo","cacador-leads","engajar","social-studio"]],
 ["Operação",["atendimento","relatorios","equipe"]],
 ["Inteligência artificial",["assistente-ia","inteligencia","auditor-site"]],
 ["Sistema",["super-admin","command-center","integracoes","conta-google","gestao-agencia","central-aquisicao"]]
];
export function referenceMenu(groups,sections=[]){
 const available=new Map([...groups,...sections].flatMap(g=>g.items).map(i=>[i.id,i]));
 const blocks=REFERENCE_GROUPS.map(([label,ids])=>({label,items:ids.flatMap(id=>{const item=available.get(id);available.delete(id);return item?[item]:[];})})).filter(g=>g.items.length);
 if(available.size)blocks.push({label:"Outras funcionalidades",items:[...available.values()]});
 return blocks;
}
const ready=(s,k)=>s[k]?.state==="ready"&&Array.isArray(s[k].data)?s[k].data:null;
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}/.test(x)?x.slice(0,10):null;
const openTask=t=>!["done","completed","concluido"].includes(String(t.status||"").toLowerCase());
const count=(rows,pred)=>rows===null?null:rows.filter(pred).length;
const brl=rows=>rows!==null&&rows.every(r=>r.amount!==""&&r.amount!=null&&Number.isFinite(Number(r.amount))&&Number(r.amount)>=0&&(!r.currency||r.currency==="BRL"))?rows.reduce((a,r)=>a+Math.round(Number(r.amount)*100),0)/100:null;
const completeDates=(rows,key)=>rows!==null&&rows.every(r=>day(r[key]));
const window=(rows,key,start,end)=>completeDates(rows,key)?rows.filter(x=>day(x[key])>=start&&day(x[key])<=end):null;
export function referenceHomeModel(sources,today,days){
 const clients=ready(sources,"clients"),tasks=ready(sources,"tasks"),projects=ready(sources,"projects"),finance=ready(sources,"finance"),opps=ready(sources,"opportunities"),leads=ready(sources,"leads"),tickets=ready(sources,"tickets");
 const start=moveDay(today,-days+1),prev=moveDay(start,-days),receber=finance?.filter(r=>r.kind==="receber")??null;
 const paid=rows=>rows===null?null:brl(rows.filter(r=>r.status==="pago"));
 const now=window(receber,"due_date",start,today),prior=window(receber,"due_date",prev,moveDay(start,-1));
 const taskToday=tasks?.filter(r=>openTask(r)&&day(r.due_date)===today)??null;
 const overdue=count(tasks,r=>openTask(r)&&day(r.due_date)&&day(r.due_date)<today);
 const pending=window(receber?.filter(r=>r.status!=="pago")??null,"due_date",today,moveDay(today,7));
 const stages=opps===null?null:CRM_STAGES.filter(s=>OPEN_STAGES.has(s.id)).map(s=>({...s,count:opps.filter(o=>o.stage===s.id).length}));
 const sourcesMap=leads===null?null:new Map(); if(sourcesMap)for(const l of leads){const name=String(l.source||"Não informada");sourcesMap.set(name,(sourcesMap.get(name)||0)+1);}
 const origin=sourcesMap?[...sourcesMap].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value):null;
 const timeline=tasks===null?null:[...taskToday].slice(0,4);
 const future=pending===null?null:brl(pending);
 const financeSeries=completeDates(finance,"due_date")&&brl(finance)!==null?Array.from({length:days},(_,i)=>{const date=moveDay(start,i);const daily=finance.filter(r=>day(r.due_date)===date&&r.status==="pago");return {date,paid:brl(daily.filter(r=>r.kind==="receber")),expenses:brl(daily.filter(r=>r.kind==="pagar"))};}):null;
 return {tickets:tickets?.filter(r=>r.status!=="resolvido")??null,clients:clients?.length??null,open:stages?stages.reduce((a,b)=>a+b.count,0):null,stages,origin,taskToday:taskToday?.length??null,overdue,timeline,paid:paid(now),priorPaid:paid(prior),financeSeries,pending:future,pendingCount:pending?.length??null,projects:projects?.filter(r=>!["concluido","completed","done"].includes(r.status))??null,start,end:today};
}
