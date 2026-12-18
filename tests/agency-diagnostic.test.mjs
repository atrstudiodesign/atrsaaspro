import test from "node:test";
import assert from "node:assert/strict";
import {VERSION,PILLARS,questionId,assess,radarPoints,compareAssessments} from "../frontend/src/features/agency-diagnostic/model.mjs";

const all=n=>Object.fromEntries(PILLARS.flatMap(p=>p.items.map((_,i)=>[questionId(p.id,i),n])));
test("seis pilares, cinco perguntas únicas em cada um e escala inteira de 0 a 4",()=>{
 assert.equal(PILLARS.length,6);
 assert.ok(PILLARS.every(p=>p.items.length===5));
 assert.equal(Object.keys(all(0)).length,30);
 assert.equal(assess({}),null);
 assert.equal(assess({...all(3),"financeiro-1":5}),null);
 assert.equal(assess({...all(3),"financeiro-1":"3"}),null);
});
test("radar e prioridades são determinísticos e respostas zero contam",()=>{
 const result=assess({...all(2),"retencao-1":0});
 assert.equal(result.metrics.find(p=>p.id==="retencao").score,40);
 assert.equal(result.priorities.length,3);
 assert.equal(result.priorities[0].id,"retencao");
 assert.equal(radarPoints(result.metrics).split(" ").length,6);
 assert.deepEqual(assess(all(4)).priorities,[]);
});
test("comparação usa mesma versão e mantém os resultados por pilar",()=>{
 const current=assess(all(4)), past=assess(all(2));
 assert.equal(current.version,VERSION);
 assert.ok(compareAssessments(current,past).every(x=>x.delta===50));
 assert.equal(compareAssessments(current,{...past,version:VERSION+1}),null);
 assert.equal(compareAssessments(current,null),null);
});
