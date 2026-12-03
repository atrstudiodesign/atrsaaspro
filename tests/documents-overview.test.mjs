import test from "node:test";
import assert from "node:assert/strict";
import {executionChecklist,searchDocuments,sourceAvailability} from "../frontend/src/features/documents/model.mjs";
test("document search includes visible text without dropping accents or mutating source",()=>{
 const rows=[{title:"Execução",detail:"São José"},{title:"Arquivo",detail:"Instalação"}];
 assert.deepEqual(searchDocuments(rows,"sao jose",x=>x.title,x=>x.detail),[rows[0]]);
 assert.deepEqual(searchDocuments(rows,"instalacao",x=>x.title,x=>x.detail),[rows[1]]);
 assert.equal(rows.length,2);
});
test("checklist requires recorded completion and empty results have no percent",()=>{
 assert.deepEqual(executionChecklist([{is_done:true},{is_done:false},{is_done:"true"}]),{done:1,remaining:2,total:3,percent:33});
 assert.equal(executionChecklist([]).percent,null);
 assert.equal(sourceAvailability({status:"fulfilled",value:{data:[]}}),"ready");
 assert.equal(sourceAvailability({status:"fulfilled",value:{data:{}}}),"error");
 assert.equal(sourceAvailability({status:"rejected",reason:{response:{status:403}}}),"restricted");
});
