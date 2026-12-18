import {test} from "node:test";
import assert from "node:assert/strict";
import {validate, Invalid, blank, authContextAllowed} from "../supabase/functions/prospecting-api/model.mjs";
test("malformed, forbidden and oversized inputs fail closed",async()=>{
 for(const payload of [null,[],{action:"unknown"},{action:"delete",kind:"__proto__",id:"x"},{action:"delete",kind:"leads",id:"a b"},{action:"seed",version:"v1",records:{leads:[]}},{action:"upsert",kind:"leads",record:{id:"l",name:"example",stage:"bad"}},{action:"upsert",kind:"metrics",record:{date:"2026-02-30",leads:0}},{action:"upsert",kind:"posts",record:{id:"p",title:"example",url:"javascript:alert(1)"}},{action:"upsert",kind:"schedules",record:{id:"s",date:"2026-12-20",time:"24:30",status:"agendado",format:"feed"}},{action:"sync",source:"ceu",records:{leads:[{externalId:"one"}]}}])await assert.rejects(validate(payload),Invalid);
 assert.equal(Object.keys(blank()).length,10);
});
test("isolates caller metadata and preserves ranges without invented views",async()=>{
 const v=await validate({action:"upsert",kind:"posts",record:{id:"p",title:"Exemplo",views:null,viewsMin:0,viewsMax:1,tenant_id:"fake",provider:"fake",origin:"external"}});
 assert.deepEqual(v.rows[0].record,{title:"Exemplo",views:null,viewsMin:0,viewsMax:1});
});
test("sync dedup and canonical measurement identity",async()=>{
 const p={action:"sync",source:"ceu",records:{posts:[{externalId:"p000",title:"Exemplo",url:"https://www.instagram.com/reel/aBcd/?utm_source=x"}]}};
 const a=(await validate(p)).rows[0];
 const b=(await validate({...p,records:{posts:[{externalId:"different",title:"Exemplo",url:"https://instagram.com/p/aBcd/"}]}})).rows[0];
 assert.equal(a.id,b.id);assert.equal(a.natural,"instagram:aBcd");
 const c=(await validate({action:"upsert",kind:"metrics",record:{id:"x",date:"2026-12-18",followers:11}})).rows[0];
 const d=(await validate({action:"seed",version:"v1",records:{metrics:[{id:"y",date:"2026-12-18",followers:12}]}})).rows[0];
 assert.equal(c.id,"metric-2026-12-18");assert.equal(c.id,d.id);
 await assert.rejects(validate({action:"sync",source:"ceu",records:{metrics:[{date:"2026-12-18"},{id:"b",date:"2026-12-18"}]}}),Invalid);
});
test("client role is never allowed and inactive membership does not authorize",()=>{
 assert.equal(authContextAllowed({role:"client",is_active:true},true),false);
 assert.equal(authContextAllowed({role:"admin",is_active:false},false),false);
 assert.equal(authContextAllowed(null,true),true);
 assert.equal(authContextAllowed({role:"sales",is_active:true},false),true);
});
