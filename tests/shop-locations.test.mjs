import test from "node:test";
import assert from "node:assert/strict";
import { areaSlug,areaRows,areaPayload } from "../frontend/src/features/shop-locations/model.mjs";
test("normalizes location identities without accepting arbitrary keys",()=>{
 assert.equal(areaSlug(" São João / Centro "),"sao-joao-centro");
 const result=areaPayload({name:" São João ",slug:"",kind:"city",sort_order:"3",tenant_id:"not-accepted"},{active:true});
 assert.equal(result.slug,"sao-joao");assert.equal(result.sort_order,3);assert.equal(result.active,true);
 assert.equal(result.tenant_id,undefined);assert.equal(result.featured,false);
});
test("rejects invalid area type, identifier, SEO length and ordering",()=>{
 const base={name:"Local",kind:"city",sort_order:"0"};
 for(const v of [{kind:"__proto__"},{slug:"---"},{sort_order:"-1"},{sort_order:"1.5"},{seo_intro:"z".repeat(2001)}])
  assert.throws(()=>areaPayload({...base,...v},{}));
});
test("filters by name, region, type and actual flags",()=>{
 const a={name:"São Paulo",kind:"city",active:true,featured:false};
 const b={name:"Lapa",region:"São Paulo",kind:"neighborhood",active:false,featured:true};
 assert.deepEqual(areaRows([a,b],"sao paulo","featured","neighborhood"),[b]);
 assert.deepEqual(areaRows([a,b],"são paulo","active","all"),[a]);
});
