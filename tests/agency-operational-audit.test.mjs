import test from "node:test";
import assert from "node:assert/strict";
import {operationalAudit} from "../frontend/src/features/agency-pilot/operational-audit.mjs";

test("distingue ausência, zero e valor não conciliado, sem retornar dados privados",()=>{
 const a=operationalAudit({available:true,leadsCount:null,proposalsCount:0,opportunities:[
  {stage:"proposta",currency:"EUR",value:0,client_id:"synthetic-id",expected_close:"2027-01-05",client:"PRIVATE_SENTINEL"},
  {stage:"lead",currency:null,value:"",client_id:null,expected_close:"2027-02-30"},
  {stage:"perdido",currency:null,value:null},
  {stage:"venda",value:-1}]});
 assert.deepEqual(a,{state:"available",open:2,leads:null,proposals:0,missingCurrency:1,missingDate:1,missingValue:1,missingClient:1,received:null});
 assert.equal(JSON.stringify(a).includes("PRIVATE_SENTINEL"),false);
 assert.equal(JSON.stringify(a).includes("synthetic-id"),false);
});
test("cache anterior não vira resultado durante falha ou carregamento",()=>{
 const opportunities=[{stage:"lead"}];
 assert.deepEqual(operationalAudit({available:false,opportunities}),{state:"unavailable"});
 assert.deepEqual(operationalAudit({available:true,loading:true,opportunities}),{state:"loading"});
});
