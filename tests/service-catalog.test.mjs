import assert from "node:assert/strict";
import test from "node:test";
import { proposalSeedFromCatalog, summarizeCatalog } from "../frontend/src/features/service-catalog/model.mjs";

const rows=[{id:"site",name:"Site",base_price:"199.90",category:"Web",active:true},
 {id:"support",name:"Suporte",base_price:null,category:"Web",active:true,recurring:true},
 {id:"old",name:"Pacote antigo",category:"Pacotes",active:false}];

test("quotes and suspensions are counted without guessing a price",()=>{
 assert.deepEqual(summarizeCatalog(rows),{active:2,recurring:1,quote:1,suspended:1,categories:[["Web",2]]});
});
test("only an active service in the current catalog can prefill the draft",()=>{
 assert.equal(proposalSeedFromCatalog(rows,"site").item.unit_price,199.9);
 assert.equal(proposalSeedFromCatalog(rows,"support").item.unit_price,"");
 assert.equal(proposalSeedFromCatalog(rows,"support").item.requiresQuote,true);
 assert.equal(proposalSeedFromCatalog(rows,"old"),null);
 assert.equal(proposalSeedFromCatalog(rows,"other-company"),null);
});
