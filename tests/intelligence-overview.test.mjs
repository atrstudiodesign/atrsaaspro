import assert from "node:assert/strict";
import test from "node:test";
import { intelligenceMetrics } from "../frontend/src/features/intelligence/model.mjs";
const today="2026-12-03";
test("distinguishes unavailable sources, confirmed zeros and missing amounts",()=>{
 const missing=intelligenceMetrics({},today);
 assert.equal(missing.finance,null);
 assert.equal(missing.clients,null);
 const clear=intelligenceMetrics({finance:[],opportunities:[],clients:[]},today);
 assert.equal(clear.finance.received,0);
 assert.equal(clear.finance.margin,null);
 assert.equal(clear.pipeline.conversion,null);
 assert.equal(clear.clients,0);
 const partial=intelligenceMetrics({finance:[{kind:"receber",status:"pago"},{kind:"pagar",status:"paid",amount:"10.01"},{kind:"receber",due_date:"2026-12-01",amount:"42.10"}]},today);
 assert.deepEqual(partial.finance,{received:null,paidOut:10.01,net:null,margin:null,open:42.1,overdue:42.1,late:1});
});
test("uses registered project estimates and canonical CRM stages without guessing",()=>{
 const data=intelligenceMetrics({projects:[{budget:100,material_cost:120,labor_cost:3,expenses:0,end_date:"2026-12-02"},{budget:100,end_date:"2026-02-30"}],opportunities:[{stage:"venda",value:40},{stage:"perdido"},{stage:"proposta",value:25},{stage:"unexpected",value:15}],leads:[{source:"__proto__"},{source:"__proto__"},{}]},today);
 assert.equal(data.projects.results[0].balance,-23);
 assert.equal(data.projects.results[1].balance,null);
 assert.equal(data.projects.late,1);
 assert.equal(data.pipeline.value,25);
 assert.equal(data.pipeline.conversion,50);
 assert.deepEqual(data.pipeline.stages.at(-1),["Sem etapa reconhecida",1]);
 assert.deepEqual(data.leadSources,[["__proto__",2],["Não informado",1]]);
});
