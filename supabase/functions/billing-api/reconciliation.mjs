// Reconciliation never infers ownership from value, due date, text or email.
export const ATR_TENANT = "d400a7f3-caa7-49f8-821d-0ead9302612b";
export const ATR_OWNER = "3137dca3-ea84-4ef8-a78e-f8390800a843";
const norm=(v)=>String(v??"").trim();
const upper=(v)=>norm(v).toUpperCase();
export const financeRef=(row)=>"atrfinance|"+row.tenant_id+"|"+row.id;
export const subscriptionRef=(row)=>"atrsaas|"+row.tenant_id+"|"+row.plan_id;
const cents=(v)=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))?Math.round(Number(v)*100):null;
export function financeOwner(entry){
 return !!entry?.client_id&&entry.clients?.tenant_id===entry.tenant_id&&
 (!entry.project_id||(entry.projects?.tenant_id===entry.tenant_id&&entry.projects?.client_id===entry.client_id))&&
 (!entry.schedule_id||(entry.finance_schedules?.tenant_id===entry.tenant_id&&entry.finance_schedules?.client_id===entry.client_id));
}
const idOk=(v)=>/^pay_[A-Za-z0-9]+$/.test(norm(v));
const validDate=(value,today)=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value&&value<=today;
export function financeIdentity(remote,entry,id){
  return !!entry&&entry.kind==="receber"&&financeOwner(entry)&&idOk(id)&&norm(remote?.id)===id&&
    (!entry.asaas_payment_id||entry.asaas_payment_id===id)&&!norm(remote?.subscription)&&
    norm(remote?.externalReference)===financeRef(entry)&&cents(entry.amount)!==null&&cents(entry.amount)===cents(remote?.value);
}
export function subscriptionIdentity(remote,sub){
  return !!sub&&sub.provider==="asaas"&&idOk(remote?.id)&&!!norm(sub.provider_subscription_id)&&
    !!norm(sub.provider_customer_id)&&norm(remote?.subscription)===sub.provider_subscription_id&&
    norm(remote?.customer)===sub.provider_customer_id&&(!norm(remote?.externalReference)||norm(remote?.externalReference)===subscriptionRef(sub));
}
export function providerState(payment,type,today){
  if(type==="PAYMENT_DELETED"||payment?.deleted===true)return "DELETED";
  if(["PAYMENT_REFUNDED"].includes(type))return "REFUNDED";
  if(["PAYMENT_PARTIALLY_REFUNDED"].includes(type))return "PARTIALLY_REFUNDED";
  if(type==="PAYMENT_REFUND_IN_PROGRESS")return "REFUND_IN_PROGRESS";
  if(type==="PAYMENT_REFUND_REQUESTED")return "REFUND_REQUESTED";
  if(type?.startsWith("PAYMENT_CHARGEBACK_")||type==="PAYMENT_AWAITING_CHARGEBACK_REVERSAL")return "CHARGEBACK";
  if(type==="PAYMENT_RECEIVED_IN_CASH_UNDONE")return "CASH_RECEIPT_UNDONE";
  if(upper(payment?.billingType)==="RECEIVED_IN_CASH")return "RECEIVED_IN_CASH";
  if(type==="PAYMENT_OVERDUE")return "OVERDUE";
  const status=upper(payment?.status);
  if(status==="RECEIVED"&&(type==="PAYMENT_CONFIRMED"||!validDate(payment?.creditDate,today)||cents(payment?.netValue)===null||cents(payment?.netValue)<0))return "RECEIVED_AWAITING_CREDIT";
  return status||"UNKNOWN";
}
export function provenCredit(payment,status,today){
  return status==="RECEIVED"&&upper(payment?.billingType)!=="RECEIVED_IN_CASH"&&validDate(payment?.creditDate,today)&&cents(payment?.netValue)!==null&&cents(payment.netValue)>=0;
}
// This distinguishes the provider's credit evidence from a manually marked ledger payment.
export function ledgerPatch(entry,payment,state,today){
  const result={asaas_status:state};
  if(provenCredit(payment,state,today))result.status="pago";
  else if(state==="OVERDUE")result.status="atrasado";
  else if(["CONFIRMED","RECEIVED_AWAITING_CREDIT","PENDING","DELETED","REFUNDED","PARTIALLY_REFUNDED","CHARGEBACK","REFUND_REQUESTED","REFUND_IN_PROGRESS"].includes(state))result.status="pendente";
  // In-cash, unknown and informational statuses must never overwrite a manual paid entry.
  return result;
}
const eventSort=(a,b)=>norm(b.provider_created_at).localeCompare(norm(a.provider_created_at))||norm(b.processed_at).localeCompare(norm(a.processed_at))||norm(a.id).localeCompare(norm(b.id));
export function summarizeReconciliation({tenant,finance,subscriptions,events,today,configured}){
 const scopedFinance=finance.filter(f=>f.tenant_id===tenant&&f.kind==="receber"),scopedSubscriptions=subscriptions.filter(s=>s.tenant_id===tenant);
 const ledger={receivables:scopedFinance.length,without_provider:scopedFinance.filter(f=>!norm(f.asaas_payment_id)).length,
  without_client:scopedFinance.filter(f=>!f.client_id).length,
  manual_paid:scopedFinance.filter(f=>f.status==="pago"&&!norm(f.asaas_payment_id)).length,
  subscriptions_without_provider:scopedSubscriptions.filter(s=>!norm(s.provider_subscription_id)||!norm(s.provider_customer_id)).length};
 const groups=new Map();
 for(const e of events){const payment=e.payment||e.payload?.payment;
  if(e.provider!=="asaas"||!norm(e.event_type).startsWith("PAYMENT_")||!idOk(payment?.id))continue;
  const g=groups.get(payment.id)||[];g.push({...e,payment});groups.set(payment.id,g);}
 const attributed={finance:0,saas:0,received:0,finance_received:0,saas_received:0,confirmed:0,overdue:0,reversed:0,unverified:0};
 const pending={count:0,credit_signal:0,confirmed:0,in_cash:0,overdue:0,reversed:0,other:0};
 let latest=null;
 for(const rows of groups.values()){
  rows.sort(eventSort);const newest=rows[0],p=newest.payment;
  if(!latest||norm(newest.processed_at)>latest)latest=norm(newest.processed_at)||latest;
  const state=providerState(p,newest.event_type,today);
  const reversalHistory=state==="RECEIVED"&&rows.some(e=>e!==newest&&["REFUNDED","PARTIALLY_REFUNDED","DELETED","CHARGEBACK","REFUND_REQUESTED","REFUND_IN_PROGRESS"].includes(providerState(e.payment,e.event_type,today)));
  // Equal or missing provider timestamp cannot establish chronology if statuses differ.
  const signature=e=>JSON.stringify([providerState(e.payment,e.event_type,today),e.tenant_id||null,norm(e.payment.customer),norm(e.payment.subscription),norm(e.payment.externalReference),cents(e.payment.value),cents(e.payment.netValue),norm(e.payment.creditDate)]);
  const distinctIdentity=field=>new Set(rows.map(e=>norm(e.payment[field])).filter(Boolean)).size>1;
  const conflict=reversalHistory||rows.some(e=>!e.provider_created_at)||["customer","subscription","externalReference"].some(distinctIdentity)||rows.some(e=>e!==newest&&e.provider_created_at===newest.provider_created_at&&signature(e)!==signature(newest));
  const f=finance.filter(w=>w.asaas_payment_id===p.id),s=subscriptions.filter(w=>norm(w.provider_subscription_id)===norm(p.subscription)&&norm(p.subscription)!=="");
  const linkedFinance=f.length===1&&s.length===0&&financeIdentity(p,f[0],p.id)?f[0]:null,
  linkedSub=s.length===1&&f.length===0&&subscriptionIdentity(p,s[0])?s[0]:null;
  const linked=linkedFinance||linkedSub;
  if(!conflict&&linked&&(!newest.tenant_id||newest.tenant_id===linked.tenant_id)){
    if(linked.tenant_id!==tenant)continue; // NEVER count other companies as this active one.
    attributed[linkedFinance?"finance":"saas"]++;
    if(provenCredit(p,state,today)){attributed.received++;attributed[linkedFinance?"finance_received":"saas_received"]++;}
    else if(state==="CONFIRMED")attributed.confirmed++;
    else if(state==="OVERDUE")attributed.overdue++;
    else if(["REFUNDED","PARTIALLY_REFUNDED","CHARGEBACK","DELETED","REFUND_REQUESTED","REFUND_IN_PROGRESS","CASH_RECEIPT_UNDONE"].includes(state))attributed.reversed++;
    else attributed.unverified++;
    continue;
  }
  // Ambiguous or unassigned receipts are platform-level review only, not an asset's revenue.
  if(newest.tenant_id&&newest.tenant_id!==tenant)continue;
  if(linked&&linked.tenant_id!==tenant)continue;
  if(f.some(v=>v.tenant_id!==tenant)||s.some(v=>v.tenant_id!==tenant))continue;
  pending.count++;
  if(conflict)pending.other++;
  else if(provenCredit(p,state,today))pending.credit_signal++;
  else if(state==="RECEIVED_IN_CASH")pending.in_cash++;
  else if(state==="CONFIRMED")pending.confirmed++;
  else if(state==="OVERDUE")pending.overdue++;
  else if(["REFUNDED","PARTIALLY_REFUNDED","CHARGEBACK","DELETED","REFUND_REQUESTED","REFUND_IN_PROGRESS","CASH_RECEIPT_UNDONE"].includes(state))pending.reversed++;
  else pending.other++;
 }
 return {source:"Eventos Asaas armazenados no ATR SaaS",tenant_id:tenant,configured,ledger,attributed,pending,latest_webhook_at:latest,distinct_provider_records:pending.count+attributed.finance+attributed.saas,all_history:true};
}
