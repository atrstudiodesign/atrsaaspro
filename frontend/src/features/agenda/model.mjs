export const agendaSources = [
  { type:"tarefa", label:"Tarefas", path:"/tasks", to:"/app/tarefas" },
  { type:"projeto", label:"Projetos", path:"/projects", to:"/app/projetos" },
  { type:"financeiro", label:"Financeiro", path:"/finance", to:"/app/financeiro" },
  { type:"proposta", label:"Propostas", path:"/commercial/proposals", to:"/app/propostas" },
  { type:"comercial", label:"Comercial", path:"/opportunities", to:"/app/crm" },
];
export const agendaRanges = { week:"Até 7 dias", today:"Hoje", late:"Vencidos", month:"Até 30 dias", all:"Todos os prazos" };
const businessDay = new Intl.DateTimeFormat("en-CA", { timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit" });
export function agendaToday(now=new Date()){
  const parts=Object.fromEntries(businessDay.formatToParts(now).map(part=>[part.type,part.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
}
export function calendarDay(value){
  const key=String(value??"").slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return "";
  const date=new Date(key+"T12:00:00Z");
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===key?key:"";
}
export function offsetDay(day,delta){
  const date=new Date(day+"T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
}
export function buildAgenda(data, money){
  const list=[];
  const amount=value=>value!==null&&value!==undefined&&String(value).trim()!==""&&Number.isFinite(Number(value))?" · "+money(value):"";
  function add(type, items, include, fields){
    const {to}=agendaSources.find(source=>source.type===type);
    items.forEach((item,index)=>{
      if(!include(item))return;
      const [rawDate,title,detail]=fields(item);
      const date=calendarDay(rawDate);
      if(date)list.push({id:type+":"+(item.id??index),type,date,title:title||"Sem título",detail,to});
    });
  }
  add("tarefa",data.tarefa, x=>x.status!=="done", x=>[x.due_date,x.title,x.assignee||"Sem responsável"]);
  add("projeto",data.projeto,x=>x.status!=="concluido",x=>[x.end_date,x.name,x.client||"Sem cliente"]);
  add("financeiro",data.financeiro,x=>x.status!=="pago",x=>[x.due_date,x.description,(x.kind==="receber"?"Receber":"Pagar")+amount(x.amount)]);
  add("proposta",data.proposta,x=>!x.archived_at&&x.status!=="arquivado",x=>[x.valid_until,x.title,(x.client_name||"Cliente")+" · validade"]);
  add("comercial",data.comercial,x=>!["venda","perdido"].includes(x.stage),x=>[x.expected_close,x.title,(x.client||"Cliente")+amount(x.value)]);
  return list.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function agendaSelection(events,today,range){
  if(range==="all")return events;
  const limit=offsetDay(today,range==="month"?30:7);
  if(range==="late")return events.filter(event=>event.date<today).reverse();
  if(range==="today")return events.filter(event=>event.date===today);
  return events.filter(event=>event.date>=today&&event.date<=limit);
}
export function agendaGroups(events){
  const groups=new Map();
  for(const event of events){
    if(!groups.has(event.date))groups.set(event.date,[]);
    groups.get(event.date).push(event);
  }
  return [...groups];
}
