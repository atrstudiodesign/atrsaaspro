import assert from "node:assert/strict";
import test from "node:test";
import { discoveryOutcome, queueOutcome } from "../frontend/src/features/google-actions/action-status.js";

test("Discovery refuses disconnected and expired sessions",()=>{
  assert.equal(discoveryOutcome({connected:false}).phase,"error");
  assert.equal(discoveryOutcome({connected:true,requires_reconnect:true}).phase,"error");
});
test("Discovery separates partial success, empty success and provider failure",()=>{
  const result=(search_console,analytics)=>discoveryOutcome({connected:true,sources:{search_console,analytics}});
  assert.equal(result({status:"ok",properties:[{id:"one"}]},{status:"error"}).phase,"partial");
  assert.equal(result({status:"ok",properties:[]},{status:"ok",properties:[]}).phase,"success");
  assert.match(result({status:"ok",properties:[]},{status:"ok",properties:[]}).message,/não retornou propriedades/);
  assert.equal(result({status:"error"},{status:"error"}).phase,"error");
});
test("Queue is complete only when confirmed by the API",()=>{
  assert.equal(queueOutcome({status:"success",message:"OK"}).phase,"success");
  assert.equal(queueOutcome({status:"failed",message:"Falhou"}).phase,"error");
  assert.equal(queueOutcome({status:"running"}).phase,"error");
  assert.equal(queueOutcome({}).phase,"error");
});
