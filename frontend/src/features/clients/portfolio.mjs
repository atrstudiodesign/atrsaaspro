export const normalizeClientSearch = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const digits = value => String(value ?? "").replace(/\D/g, "");
const filled = value => String(value ?? "").trim().length > 0;
const collate = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
export function clientKind(client) {
  return client.kind === "company" ? "company" : client.kind === "person" ? "person" : "unknown";
}
export function clientTags(tags) {
  return (Array.isArray(tags) ? tags : typeof tags === "string" ? tags.split(",") : []).map(tag=>String(tag ?? "").trim()).filter(Boolean);
}
export function hasClientContact(client) {
  return [client.email, client.phone, client.whatsapp].some(filled);
}
export function summarizeClients(clients) {
  const total = { count: clients.length, company: 0, person: 0, unknown: 0, contact: 0, noContact: 0, whatsapp: 0 };
  for (const client of clients) {
    total[clientKind(client)]++;
    total[hasClientContact(client) ? "contact" : "noContact"]++;
    if (filled(client.whatsapp)) total.whatsapp++;
  }
  return total;
}
export function selectClients(clients, {query="",kind="",contact="",sort="name"} = {}) {
  const term=normalizeClientSearch(query);
  const number=/^[\d\s().+/-]+$/.test(term) ? digits(term) : "";
  const selected=clients.filter(client=>{
    if(kind && clientKind(client)!==kind) return false;
    if(contact==="missing" && hasClientContact(client)) return false;
    if(contact==="whatsapp" && !filled(client.whatsapp)) return false;
    const words=[client.name,client.legal_name,client.tax_id,client.email,client.phone,client.whatsapp,client.address?.city,client.address?.state,...clientTags(client.tags)];
    return !term || words.some(value=>normalizeClientSearch(value).includes(term)) || number && [client.phone,client.whatsapp,client.tax_id].some(value=>digits(value).includes(number));
  });
  const stamp=client=>Date.parse(client.created_at)||0;
  return selected.sort((a,b)=>{
    const names=collate.compare(a.name ?? "",b.name ?? "")||String(a.id).localeCompare(String(b.id));
    return sort==="recent"?(stamp(b)-stamp(a)||names):names;
  });
}
export function matchesClientRecord(record, client, legacyField, clients) {
  if (record.client_id) return String(record.client_id) === String(client.id);
  const name = String(client.name ?? "").trim().toLowerCase();
  if (!name || String(record[legacyField] ?? "").trim().toLowerCase() !== name) return false;
  const candidates = clients.filter(row=>String(row.name ?? "").trim().toLowerCase() === name);
  return candidates.length===1 && String(candidates[0].id)===String(client.id);
}

export function paginateClients(rows, requestedPage) {
  const pageSize = 9;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(pageCount, Math.max(1, Number.isInteger(requestedPage) ? requestedPage : 1));
  const offset = (page - 1) * pageSize;
  const visible = rows.slice(offset, offset + pageSize);
  return { rows:visible, page, pageCount, from:visible.length?offset+1:0, to:offset+visible.length };
}
