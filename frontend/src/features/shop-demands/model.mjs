export const stages = Object.freeze([
  ["new", "Nova"], ["review", "Em análise"], ["quoted", "Orçamento enviado"],
  ["approved", "Aprovada"], ["working", "Em execução"], ["done", "Concluída"], ["lost", "Perdida"],
]);
export const stageName = key => stages.find(([id]) => id === key)?.[1] || "Etapa desconhecida";
export const urgencyName = key => ({low:"Baixa",normal:"Normal",high:"Alta"}[key] || "Não informada");
const normalize = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function filterDemands(rows, stage, query) {
  const q=normalize(query.trim());
  return rows.filter(row => (!stage || row.status === stage)
    && (!q || [row.contact_name,row.contact_email,row.service_name,row.description].some(text=>normalize(text).includes(q))));
}
export function demandSummary(rows) {
  return {
    open: rows.filter(row=>!["done","lost"].includes(row.status)).length,
    high: rows.filter(row=>row.urgency==="high"&&!["done","lost"].includes(row.status)).length,
    done: rows.filter(row=>row.status==="done").length,
  };
}

export const origins = Object.freeze([
  ["site","Site"],["email","E-mail"],["whatsapp","WhatsApp"],["phone","Telefone"],["other","Outra"],
]);
export const originName = value=>origins.find(([key])=>key===value)?.[1]||"Não informada";
export function estimateInCents(value) {
  const raw=String(value??"").trim();
  if(!raw)return null;
  const [whole,fraction=""]=raw.split(/[,.]/);
  if(!/^\d{1,9}([,.]\d{1,2})?$/.test(raw))throw new Error("Informe o orçamento com até duas casas decimais, por exemplo 1500,50.");
  return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}
export function moveDemandPayload(row, stage) {
  return row?.id && Number.isInteger(row.revision) && row.revision>=0 && row.status!==stage
    && stages.some(([id])=>id===stage) ? {revision:row.revision,status:stage,note:""} : null;
}
