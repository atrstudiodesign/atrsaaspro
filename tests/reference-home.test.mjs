import test from "node:test";
import assert from "node:assert/strict";
import {referenceMenu,referenceHomeModel} from "../frontend/src/features/premium-workspace/reference-home-model.mjs";
const ready=data=>({state:"ready",data});
test("ordem do mockup conserva somente as rotas já autorizadas",()=>{
 const nav=referenceMenu([{label:"A",items:[{id:"crm"},{id:"dashboard"},{id:"clientes"},{id:"extra"}]}],[]);
 assert.deepEqual(nav.flatMap(g=>g.items.map(v=>v.id)),["dashboard","clientes","crm","extra"]);
 assert.ok(!nav.some(g=>g.items.some(v=>v.id==="engajar")));
});
test("fontes ausentes não são zero; não inventa receita nem meta",()=>{
 const m=referenceHomeModel({finance:{state:"error"},leads:{state:"forbidden"}},"2026-12-28",7);
 assert.equal(m.paid,null);assert.equal(m.origin,null);assert.equal(m.open,null);
 assert.equal(m.financeSeries,null);assert.equal(m.taskToday,null);
});
test("valor liquidado por vencimento exclui aberto, moeda divergente invalida composição",()=>{
 const records=[{kind:"receber",amount:50,status:"pago",currency:"BRL",due_date:"2026-12-28"},{kind:"receber",amount:20,status:"pendente",currency:"BRL",due_date:"2026-12-28"}];
 const s={finance:ready(records),clients:ready([]),opportunities:ready([{stage:"lead"},{stage:"venda"}]),leads:ready([{source:"Site"}]),tasks:ready([{status:"todo",due_date:"2026-12-28"}])};
 const m=referenceHomeModel(s,"2026-12-28",7);
 assert.equal(m.paid,50);assert.equal(m.pending,20);assert.equal(m.open,1);assert.equal(m.clients,0);assert.equal(m.taskToday,1);
 const foreign=referenceHomeModel({...s,finance:ready([{...records[0],currency:"EUR"}])},"2026-12-28",7);
 assert.equal(foreign.paid,null);assert.equal(foreign.financeSeries,null);
});
