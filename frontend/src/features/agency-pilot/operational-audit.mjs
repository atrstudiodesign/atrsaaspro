import {validCurrency} from "./model.mjs";
const open=new Set(["lead","contato","oportunidade","proposta"]);
function validDay(v) {
 const s=String(v??"").slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+"T00:00:00.000Z");
 return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;
}
export function operationalAudit({opportunities,available,loading,leadsCount,proposalsCount}){
 if(loading===true)return {state:"loading"};
 if(available!==true||!Array.isArray(opportunities))return {state:"unavailable"};
 const rows=opportunities.filter(x=>x&&open.has(x.stage));
 let missingCurrency=0,missingDate=0,missingValue=0,missingClient=0;
 for(const row of rows){
  if(!validCurrency(row.currency))missingCurrency++;
  if(!validDay(row.expected_close))missingDate++;
  const raw=typeof row.value==="number"||typeof row.value==="string"?String(row.value).trim():"";
  if(!raw||!Number.isFinite(Number(raw))||Number(raw)<0)missingValue++;
  if(typeof row.client_id!=="string"||!row.client_id.trim())missingClient++;
 }
 const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
 // Report counts only. Never attach CRM payloads, IDs, notes, customer names or any assumed receipts.
 return {state:"available",open:rows.length,leads:count(leadsCount),proposals:count(proposalsCount),missingCurrency,missingDate,missingValue,missingClient,received:null};
}
