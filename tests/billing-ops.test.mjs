import assert from "node:assert/strict";
import {test} from "node:test";
import {billingState,canRetryWebhook,selectWebhooks,webhookState,displayDate} from "../frontend/src/features/billing-ops/model.js";

test("billing never describes suspended, overdue or unknown subscriptions as active",()=>{
  assert.equal(billingState("suspended")[0],"Suspensa");
  assert.equal(billingState("past_due")[0],"Em atraso");
  assert.equal(billingState("canceled")[0],"Cancelada");
  assert.equal(billingState("unknown")[0],"Status não reconhecido");
});
test("incoming webhook audit distinguishes processed from received and never offers to retry a rejection",()=>{
  assert.equal(webhookState("received")[0],"Recebido");
  assert.equal(webhookState("processed")[0],"Processado");
  assert.equal(canRetryWebhook({status:"failed"}),true);
  for(const s of ["pending","received","processed","rejected"])assert.equal(canRetryWebhook({status:s}),false);
  assert.equal(displayDate("invalid"),"—");
});
test("webhook filters work together and not from hidden payloads",()=>{
  const rows=[{provider:"mercado_pago",event_key:"Informação",status:"failed"},{provider:"asaas",event_key:"Informação",status:"processed",payload:{id:"secret"}}];
  assert.deepEqual(selectWebhooks(rows,{query:"Informacao",provider:"mercado_pago",status:"failed"}),[rows[0]]);
  assert.deepEqual(selectWebhooks(rows,{query:"secret"}),[]);
});
