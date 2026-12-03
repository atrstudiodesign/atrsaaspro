const UUID=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const sources={lead:["/app/crm","lead"],opportunity:["/app/crm","opportunity"],proposal:["/app/propostas","proposal"],service_order:["/app/atendimento","os"]};
export function originLink(source,id){
  const route=Object.hasOwn(sources,source)?sources[source]:null;
  if(!route||typeof id!=="string"||!UUID.test(id))return null;
  return route[0]+"?"+new URLSearchParams({origem:route[1],registro:id});
}

export function originFocus(params,allowed){
  const kind=params.get("origem"),id=params.get("registro");
  return allowed.includes(kind)&&id&&UUID.test(id)?{kind,id}:null;
}

export function postServiceCandidates(rows,since,today){
  return rows.filter(row=>{
    if(!["done","completed"].includes(String(row?.status||"").toLowerCase()))return false;
    const base=String(row.accepted_at||row.created_at||"").slice(0,10);
    return /^\d{4}-\d{2}-\d{2}$/.test(base)&&base>=since&&base<=today;
  });
}

export function activeAssignees(value){
  if(!Array.isArray(value))return [];
  return [...new Set(value.filter(row=>row?.is_active===true&&row.role!=="client")
    .map(row=>String(row.profiles?.name||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
}
