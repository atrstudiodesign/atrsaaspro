import {test} from "node:test";
import assert from "node:assert/strict";
import {buildModelInput,knownRecommendations,recommend} from "../supabase/functions/agency-diagnostic-ai/model.mjs";
const input=buildModelInput(1,[80,30,40,60,70,90]);
const selections={choices:[{pillar:"operacao",code:"capacidade"},{pillar:"marketing",code:"origem"},{pillar:"financeiro",code:"margem"}]};
test("pontuações precisam corresponder exatamente ao formato da avaliação persistida",()=>{
 assert.equal(buildModelInput(1,[1,5,10,15,20,25]),null);
 assert.equal(buildModelInput(2,[0,0,0,0,0,0]),null);
 assert.equal(buildModelInput(1,[100,100,100,100,100,100]),null);
 assert.deepEqual(Object.keys(input).sort(),["options","pillars","version"]);
 assert.deepEqual(input.options.map(x=>x.pillar),["marketing","operacao","financeiro"]);
});
test("aceita somente ações estáticas das prioridades corretas",()=>{
 assert.equal(knownRecommendations(input,selections).length,3);
 assert.equal(knownRecommendations(input,{choices:[...selections.choices.slice(0,2),{pillar:"financeiro",code:"outro"}]}),null);
 assert.equal(knownRecommendations(input,{choices:[...selections.choices.slice(0,2),selections.choices[0]]}),null);
});
test("sem confirmação atômica não tenta usar provedor",async ()=>{
 const generate=()=>assert.fail("provedor não deve ser invocado");
 assert.equal((await recommend({input,reserve:()=>false,generate})).status,429);
 assert.equal((await recommend({input,reserve:()=>null,generate})).status,503);
 assert.equal((await recommend({input,reserve:()=>{throw new Error()},generate})).status,503);
});
test("provedor simulado só é acessado após reserva e falha não solicita segunda tentativa",async ()=>{
 const order=[];const result=await recommend({input,reserve:()=>{order.push("quota");return true},generate:data=>{assert.equal(data,input);order.push("provider");return selections}});
 assert.equal(result.status,200);assert.deepEqual(order,["quota","provider"]);
 let count=0;
 assert.equal((await recommend({input,reserve:()=>true,generate:()=>{count++;throw new Error()}})).status,502);
 assert.equal(count,1);
});
