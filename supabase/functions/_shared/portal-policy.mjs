export const publicProposalStatuses=["sent","viewed","approved"];
export const publicContractStatuses=["active","signed"];
export const publicMeasurementStatuses=["submitted","approved","rejected","invoiced"];
const pick=(record,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(record,key)).map(key=>[key,record[key]]));
const list=value=>Array.isArray(value)?value:[];
export const inClientScope=(row,tenantId,clientId)=>!!row?.id&&row.tenant_id===tenantId&&row.client_id===clientId;
const scope=(rows,t,c)=>list(rows).filter(row=>inClientScope(row,t,c));
export const brDate=(now=new Date())=>{const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(part=>[part.type,part.value]));return parts.year+"-"+parts.month+"-"+parts.day;};
export function mayApproveProposal(row,allowed,today=brDate()){
 return allowed===true&&["sent","viewed"].includes(row?.status)&&!row.archived_at&&!row.approved_at&&!row.signed_at&&!row.accepted_at&&(!row.valid_until||(/^\d{4}-\d{2}-\d{2}$/.test(row.valid_until)&&row.valid_until>=today));
}
const currency=value=>["BRL","EUR","USD"].includes(value)?value:null;
export function portalSummaryRows({tenantId,clientId,projects,tickets,finance,proposals,proposalItems,contracts,orders,measurements,reports,canApprove,canAccept}){
 const scopedProposals=scope(proposals,tenantId,clientId).filter(row=>!row.archived_at&&publicProposalStatuses.includes(row.status));
 return {
  projects:scope(projects,tenantId,clientId).map(row=>pick(row,["id","name","status","start_date","end_date","created_at"])),
  tickets:scope(tickets,tenantId,clientId).map(row=>pick(row,["id","subject","status","priority","technician","created_at"])),
  finance:scope(finance,tenantId,clientId).filter(row=>row.kind==="receber").map(row=>pick(row,["id","description","kind","amount","due_date","status","created_at"])),
  proposals:scopedProposals.map(row=>({...pick(row,["id","number","title","document_kind","status","valid_until","subtotal","discount","total","installments","scope","terms","payment_terms","approved_at","signed_at","accepted_at","created_at"]),currency:currency(row.currency),can_approve:mayApproveProposal(row,canApprove),items:list(proposalItems).filter(item=>item.tenant_id===tenantId&&item.proposal_id===row.id).map(item=>pick(item,["id","description","quantity","unit_price","total","sort_order"]))})),
  contracts:scope(contracts,tenantId,clientId).filter(row=>!row.archived_at&&publicContractStatuses.includes(row.status)).map(row=>({...pick(row,["id","contract_number","title","status","total","effective_start","effective_end","signed_at"]),currency:currency(row.source_snapshot?.proposal?.currency)})),
  service_orders:scope(orders,tenantId,clientId).map(row=>({...pick(row,["id","number","title","status","technician","scheduled_at","problem_reported","accepted_at","created_at"]),can_accept:canAccept===true&&row.status==="done"&&!row.accepted_at})),
  measurements:scope(measurements,tenantId,clientId).filter(row=>publicMeasurementStatuses.includes(row.status)).map(row=>pick(row,["id","number","status","reference_start","reference_end","amount","approved_at","created_at"])),
  service_reports:scope(reports,tenantId,clientId).filter(row=>row.status==="delivered").map(row=>({...pick(row,["id","report_number","title","period_start","period_end","summary","total_items","delivered_at"]),service_report_items:list(row.service_report_items).filter(item=>inClientScope(item,tenantId,clientId)&&item.report_id===row.id).map(item=>pick(item,["id","title","description","status","performed_at","quantity","unit","public_notes","sort_order"]))}))
 };
}
export function privateProjectFilePath(filePath,tenantId,clientId,projectId){
 if(typeof filePath!=="string"||!tenantId||!clientId||!projectId)return false;
 const prefix=tenantId+"/"+clientId+"/"+projectId+"/";
 return filePath.startsWith(prefix)&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\.(?:pdf|jpg|png|webp|txt))?$/i.test(filePath.slice(prefix.length));
}
