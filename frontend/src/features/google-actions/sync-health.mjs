export const SOURCE_LABELS={search_console:"Search Console",analytics:"Analytics 4",ads:"Google Ads",business_profile:"Perfil da Empresa"};
const MAX_AGE=36*60*60*1000;
export function freshness(stamp,now=Date.now()){
 const t=typeof stamp==="string"?Date.parse(stamp):NaN;
 if(!Number.isFinite(t)||t>now)return "unconfirmed";
 return now-t>MAX_AGE?"stale":"fresh";
}
export function collectionHealth(source,details,now=Date.now()){
 if(!details)return {state:"loading",label:"Consultando configuração"};
 if(source==="business_profile"&&!details.authorized)return {state:"warning",label:"Autorização pendente"};
 if(!details.configured)return {state:"warning",label:source==="business_profile"?"Ficha não vinculada":"Propriedade não vinculada"};
 if(source==="business_profile")return {state:"info",label:"Ficha vinculada; consulta ao vivo separada"};
 if(!details.ready)return {state:"warning",label:"Autorização offline pendente"};
 const c=details.last_collection,attempt=details.last_attempt;
 if(["error","oauth_error"].includes(attempt?.status)&&(!c?.synced_at||Date.parse(attempt.completed_at)>=Date.parse(c.synced_at)))return {state:"warning",label:attempt.status==="oauth_error"?"Última tentativa: OAuth indisponível":"Última tentativa de coleta não confirmada"};
 if(!c)return {state:"warning",label:"Primeira coleta ainda não confirmada"};
 if(c.status==="error")return {state:"warning",label:"Não foi possível consultar o histórico desta fonte"};
 if(c.status!=="ok")return {state:"warning",label:"Coleta ainda não confirmada"};
 const age=freshness(c.synced_at,now);
 if(age!=="fresh")return {state:"warning",label:age==="stale"?"Coleta atrasada (mais de 36h)":"Horário de coleta não confirmado"};
 if(c.daily_count===0)return {state:"warning",label:"API respondeu; nenhuma linha diária confirmada"};
 if(source==="ads"&&!c.currency)return {state:"warning",label:"Moeda não confirmada"};
 if(c.reported_through&&c.period_end&&c.reported_through<c.period_end)return {state:"info",label:"Dados parciais; Google ainda não reportou toda a janela"};
 return {state:"ok",label:"Coleta recente confirmada"};
}
export function businessLocationInput(value){
 const id=String(value??"").trim();
 return /^(?:locations\/)?[0-9]{1,30}$/.test(id)?"locations/"+id.replace(/^locations\//,""):"";
}
export function confirmedMetric(source,key){
 if(!source||source.status!=="ok"||Array.isArray(source.daily)&&source.daily.length===0)return null;
 if(key==="cost"&&!(typeof source.currency==="string"&&/^[A-Z]{3}$/.test(source.currency)))return null;
 const v=source[key];return typeof v==="number"&&Number.isFinite(v)?v:null;
}
