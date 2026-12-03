import { CRM_STAGES, OPEN_STAGES } from "../crm-overview/model.mjs";
import { calendarDay } from "../agenda/model.mjs";

const paid=row=>["pago","paid","recebido","received"].includes(String(row.status??"").toLowerCase());
const done=row=>["done","concluido","concluído","completed"].includes(String(row.status??"").toLowerCase());
const number=value=>value==null||String(value).trim()===""||!Number.isFinite(Number(value))?null:Number(value);
function total(rows,field){
  const values=rows.map(row=>number(row[field]));
  return values.includes(null)?null:values.reduce((sum,value)=>sum+Math.round(value*100),0)/100;
}
function past(value,today){
  const day=calendarDay(value);
  return !!day&&day<today;
}
export function intelligenceMetrics(data,today){
  let finance=null,pipeline=null,projects=null;
  if(data.finance){
    const incoming=data.finance.filter(row=>row.kind==="receber");
    const outgoing=data.finance.filter(row=>row.kind==="pagar");
    const open=incoming.filter(row=>!paid(row));
    const overdue=open.filter(row=>past(row.due_date,today));
    const received=total(incoming.filter(paid),"amount");
    const paidOut=total(outgoing.filter(paid),"amount");
    const net=received===null||paidOut===null?null:Math.round((received-paidOut)*100)/100;
    finance={received,paidOut,net,margin:received>0&&net!==null?net/received*100:null,open:total(open,"amount"),overdue:total(overdue,"amount"),late:overdue.length};
  }
  if(data.opportunities){
    const active=data.opportunities.filter(row=>OPEN_STAGES.has(row.stage));
    const wins=data.opportunities.filter(row=>row.stage==="venda");
    const lost=data.opportunities.filter(row=>row.stage==="perdido").length;
    const volume=total(wins,"value");
    const stages=CRM_STAGES.map(({id,label})=>[label,data.opportunities.filter(row=>row.stage===id).length]);
    const unknown=data.opportunities.filter(row=>!CRM_STAGES.some(stage=>stage.id===row.stage)).length;
    if(unknown)stages.push(["Sem etapa reconhecida",unknown]);
    pipeline={open:active.length,value:total(active,"value"),conversion:wins.length+lost?wins.length/(wins.length+lost)*100:null,ticket:volume!==null&&wins.length?volume/wins.length:null,stages};
  }
  if(data.projects){
    const active=data.projects.filter(row=>!done(row));
    const results=data.projects.map((row,index)=>{
      const budget=number(row.budget);
      const costs=[number(row.material_cost),number(row.labor_cost),number(row.expenses)];
      const cost=costs.includes(null)?null:costs.reduce((sum,value)=>sum+Math.round(value*100),0)/100;
      const balance=budget===null||cost===null?null:Math.round((budget-cost)*100)/100;
      return {id:row.id??index,name:row.name||"Projeto sem nome",client:row.client,budget,cost,balance,margin:balance!==null&&budget>0?balance/budget*100:null};
    }).sort((a,b)=>(b.balance??-Infinity)-(a.balance??-Infinity));
    projects={active:active.length,late:active.filter(row=>past(row.end_date,today)).length,results};
  }
  let leadSources=null;
  if(data.leads){
    const counts=new Map();
    for(const row of data.leads){const label=String(row.source??"").trim()||"Não informado";counts.set(label,(counts.get(label)||0)+1);}
    leadSources=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  }
  return {finance,pipeline,projects,leadSources,leads:data.leads?.length??null,clients:data.clients?.length??null,newClients:data.clients?.filter(row=>calendarDay(row.created_at).slice(0,7)===today.slice(0,7)).length??null,tasksLate:data.tasks?.filter(row=>!done(row)&&past(row.due_date,today)).length??null,proposals:data.proposals?.length??null};
}
