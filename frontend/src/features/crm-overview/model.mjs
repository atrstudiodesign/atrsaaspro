export const CRM_STAGES=[
  {id:"lead",label:"Lead"},{id:"contato",label:"Contato"},{id:"oportunidade",label:"Oportunidade"},
  {id:"proposta",label:"Proposta"},{id:"venda",label:"Venda"},{id:"perdido",label:"Perdido"},
];
export const OPEN_STAGES=new Set(["lead","contato","oportunidade","proposta"]);
export function summarizePipeline(rows) {
  const stageMap=new Map(CRM_STAGES.map(({id})=>[id,0]));
  let unclassified=0,openCents=0,wonCents=0;
  for(const row of rows){
    if(stageMap.has(row.stage))stageMap.set(row.stage,stageMap.get(row.stage)+1);
    else unclassified++;
    if(row.value==null||row.value===""||!Number.isFinite(Number(row.value)))continue;
    const cents=Math.round(Number(row.value)*100);
    if(OPEN_STAGES.has(row.stage))openCents+=cents;
    if(row.stage==="venda")wonCents+=cents;
  }
  return {open:openCents/100,won:wonCents/100,stages:CRM_STAGES.map(x=>({...x,count:stageMap.get(x.id)})).concat(unclassified?[{id:"unknown",label:"Sem etapa conhecida",count:unclassified}]:[])};
}
export function selectOpportunities(rows,stage){
  if(stage==="all")return rows;
  if(stage==="unknown")return rows.filter(x=>!CRM_STAGES.some(s=>s.id===x.stage));
  return rows.filter(x=>x.stage===stage);
}
