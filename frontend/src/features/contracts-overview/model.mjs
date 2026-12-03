export function groupContracts(rows) {
  const groups=new Map();
  for(const row of rows){
    const key=row.client_id?v(row.client_id):`unlinked:${row.rowType}:${row.id}`;
    if(!groups.has(key))groups.set(key,{key,label:row.client||"Cliente não identificado",rows:[]});
    groups.get(key).rows.push(row);
  }
  return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,"pt-BR"));
}
const v=(id)=>"client:"+id;
export function paymentRowsForLink(ledger, link) {
  if(!link?.schedule_id)return [];
  return ledger.filter(row=>row.schedule_id===link.schedule_id&&(!link.tenant_id||link.tenant_id===row.tenant_id));
}
export function contractCounts(rows) {
  const valid=(row)=>["active","signed"].includes(row.visualStatus);
  const active=rows.filter(valid);
  const ending=active.filter(row=>Number.isInteger(row.remaining)&&row.remaining>=0&&row.remaining<=30);
  const status=new Map();
  for(const row of rows){const key=row.visualStatus||"unknown";status.set(key,(status.get(key)||0)+1);}
  const value=active.reduce((sum,row)=>Number.isFinite(row.value)?sum+Math.round(row.value*100):sum,0)/100;
  return {active,ending,value,status:[...status]};
}
