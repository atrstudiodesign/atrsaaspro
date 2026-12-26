import test from "node:test";import assert from "node:assert/strict";
import {executiveModel,previousPeriod} from "../frontend/src/features/premium-workspace/executive-model.mjs";
const period={start:"2026-12-01",end:"2026-12-07"};
const data=rows=>({state:"ready",data:rows}); 
test("sources not confirmed stay unknown and no fake money/series",()=>{const m=executiveModel({},period);assert.ok(m.metrics.every(x=>x.value===null));assert.equal(m.taskDays,null);assert.equal(m.sourceCount,0);});
test("cohort metrics and tax only use confirmed data, period and project",()=>{const rows={clients:data([{id:"c",name:"Cliente de teste"}]),projects:data([{id:"p",client_id:"c",name:"Projeto de teste",created_at:"2026-12-02"},{id:"q",name:"Outro",created_at:"2026-11-28"}]),tasks:data([{id:"1",project_id:"p",status:"done",created_at:"2026-12-02"},{id:"2",project_id:"p",status:"doing",created_at:"2026-12-03"},{id:"3",project_id:"q",status:"done",created_at:"2026-12-03"},{id:"4",project_id:"p",status:"done",created_at:"2026-11-25"}]),finance:data([{id:"f",project_id:"p",kind:"receber",status:"pago",amount:"100",due_date:"2026-12-03"},{id:"f2",project_id:"p",kind:"pagar",status:"pago",amount:"99",due_date:"2026-12-04"}]),proposals:data([])};
const m=executiveModel(rows,period,"c","p");
assert.deepEqual(m.metrics.map(x=>x.value),[100,1,2,0,50]);assert.equal(m.byProject[0].done,1);assert.equal(m.taskDays.reduce((a,r)=>a+r.total,0),2);assert.equal(m.metrics[2].previous,1);assert.deepEqual(previousPeriod(period),{start:"2026-11-24",end:"2026-11-30"});
const f=executiveModel({...rows,finance:data([{kind:"receber",currency:"EUR",amount:10,status:"pago",due_date:"2026-12-03"}])},period);assert.equal(f.metrics[0].value,null);
});
test("missing record dates make the respective metric unavailable",()=>{const m=executiveModel({tasks:data([{status:"done"}])},period);assert.equal(m.taskDays,null);assert.equal(m.metrics[2].value,null);});

test("timestamps after midnight UTC are grouped by Brasília calendar date",()=>{const m=executiveModel({tasks:data([{status:"done",created_at:"2026-12-01T01:00:00Z"},{status:"done",created_at:"2026-12-01T04:00:00Z"}])},period);assert.equal(m.metrics[2].value,1);assert.equal(m.metrics[2].previous,1);});
