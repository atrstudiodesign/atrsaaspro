// P1: deterministic identification by the declared fiscal document, never by name/email.
export function declaredIdentityKey(record) {
  const country=String(record?.address?.country??"").trim().toLowerCase();
  const jurisdiction=["brasil","brazil","br"].includes(country)?"BR":["portugal","pt"].includes(country)?"PT":null;
  const raw=String(record?.tax_id??"").trim();
  if(!jurisdiction||!raw||!/^[0-9./ -]+$/.test(raw)) return null;
  const digits=raw.replace(/[^0-9]/g,"");
  if((jurisdiction==="BR"&&![11,14].includes(digits.length))||(jurisdiction==="PT"&&digits.length!==9)||/^(\d)\1+$/.test(digits)) return null;
  return jurisdiction+":"+digits;
}
export const tenantRows=(rows,tenantId)=>Array.isArray(rows)&&tenantId?rows.filter(row=>row?.tenant_id===tenantId):[];
export function duplicateClientIdentity(record, rows, tenantId, editingId=null) {
  const key=declaredIdentityKey(record);
  return key?tenantRows(rows,tenantId).filter(row=>row.id!==editingId&&declaredIdentityKey(row)===key):[];
}
export function confirmedClientLink(row,client,tenantId) {
  return Boolean(tenantId&&client?.id&&row?.tenant_id===tenantId&&client?.tenant_id===tenantId&&row.client_id===client.id);
}
// Existing project links are intentionally immutable in this UI: reassignment can transfer private portal data.
export function projectClientFields({editingId,existingClientId,selectedClientId,clients,tenantId}) {
  if(editingId&&existingClientId) return {};
  if(!selectedClientId) {
    if(editingId) return {};
    throw new Error("Escolha um cliente já cadastrado nesta empresa.");
  }
  const matches=tenantRows(clients,tenantId).filter(row=>row.id===selectedClientId&&String(row.name??"").trim());
  if(matches.length!==1) throw new Error("Cadastro de cliente não confirmado; atualize a lista.");
  return {client_id:matches[0].id,client:matches[0].name};
}
export function linkCounts(rows,tenantId,clients) {
  if(!Array.isArray(rows)||!tenantId||rows.some(row=>row?.tenant_id!==tenantId)||!Array.isArray(clients)||clients.some(row=>row?.tenant_id!==tenantId)) return null;
  const confirmed=new Set(clients.map(row=>row.id));
  const linked=rows.filter(row=>row.client_id&&confirmed.has(row.client_id)).length;
  const invalid=rows.filter(row=>row.client_id&&!confirmed.has(row.client_id)).length;
  return {total:rows.length,linked,unlinked:rows.length-linked,invalid};
}
