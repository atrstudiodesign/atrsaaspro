import assert from "node:assert/strict";
import test from "node:test";
import {matchesClientRecord,selectClients,summarizeClients} from "../frontend/src/features/clients/portfolio.mjs";
const a={id:"a",name:"Ótica São José",kind:"company",whatsapp:"+55 (11) 99999-0000",address:{city:"Brasília"},tags:["Retenção"],created_at:"2026-01-01"};
const b={id:"b",name:"Ana",kind:"person",created_at:"2026-12-01",email:" "};
const c={id:"c",name:"Antigo",kind:null,phone:"123"};
test("portfolio filters actual kind, contact and normalized fields",()=>{
 const select=options=>selectClients([a,b,c],options).map(x=>x.id);
 for(const query of ["otica","sao jose","brasília","retencao","11999990000"])assert.deepEqual(select({query,kind:"company",contact:"whatsapp"}),["a"]);
 assert.deepEqual(select({contact:"missing"}),["b"]);
 assert.deepEqual(select({kind:"unknown"}),["c"]);
 assert.deepEqual(select({sort:"recent"}),["b","a","c"]);
 assert.deepEqual(summarizeClients([a,b,c]),{count:3,company:1,person:1,unknown:1,contact:2,noContact:1,whatsapp:1});
});
test("an explicit ID wins over legacy names; same-name clients stay distinct",()=>{
 const same={...a,id:"other"};
 assert.equal(matchesClientRecord({client_id:"other",client:a.name},a,"client",[a,same]),false);
 assert.equal(matchesClientRecord({client_id:"a"},a,"client",[a,same]),true);
 assert.equal(matchesClientRecord({client:a.name},a,"client",[a,same]),false);
 assert.equal(matchesClientRecord({client:a.name},a,"client",[a,b]),true);
});
