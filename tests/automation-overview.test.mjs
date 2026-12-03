import test from "node:test";
import assert from "node:assert/strict";
import {canRunManually,dispatchStatus,filterAutomationRules,summarizeAutomation} from "../frontend/src/features/automation/model.mjs";
const rules=[{id:"a",name:"Cobrança",enabled:true,mode:"both",module:"Financeiro"},{id:"b",name:"Lembrete",enabled:false,mode:"automatic",module:"Projetos"}];
test("counts real runs and enabled automatic rules separately",()=>{
 assert.deepEqual(summarizeAutomation(rules,[{status:"success"},{status:"failed"},{status:"future"}]),{active:1,automatic:1,groups:{success:1,failed:1,running:0,skipped:0,other:1}});
 assert.deepEqual(filterAutomationRules(rules,{state:"active",search:"cobranca",module:"Financeiro"}).map(x=>x.id),["a"]);
 assert.equal(canRunManually(rules[0]),true);
 assert.equal(canRunManually({...rules[0],enabled:false}),false);
});
test("a skipped workflow, empty result, or mismatched rule never reports success",()=>{
 assert.deepEqual(dispatchStatus({results:[]},"a"),{status:"unconfirmed"});
 assert.deepEqual(dispatchStatus({results:[{rule_id:"b",status:"success"}]},"a"),{status:"unconfirmed"});
 assert.equal(dispatchStatus({results:[{rule_id:"a",status:"skipped"}]},"a").status,"skipped");
 assert.equal(dispatchStatus({results:[{rule_id:"a",status:"success"}]},"a").status,"success");
});
