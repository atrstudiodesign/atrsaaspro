import assert from "node:assert/strict";
import test from "node:test";
import {declaredIdentityKey,duplicateClientIdentity,confirmedClientLink,projectClientFields,linkCounts} from "../frontend/src/features/clients/identity.mjs";
const a={id:"a",tenant_id:"t1",name:"Cliente A",address:{country:"Brasil"},tax_id:"123.456.789-09"};
const b={...a,id:"b",tenant_id:"t2",address:{country:"BR"},tax_id:"12345678909"};
const candidate={address:{country:"brazil"},tax_id:"12345678909"};
test("same declared CPF/CNPJ/NIF in same tenant/jurisdiction; do not infer by name/email",()=>{
 assert.equal(declaredIdentityKey(a),"BR:12345678909");
 assert.equal(declaredIdentityKey({tax_id:"12.345.678/0001-90",address:{country:"BR"}}),"BR:12345678000190");
 assert.equal(declaredIdentityKey({tax_id:"123 456 789",address:{country:"PT"}}),"PT:123456789");
 assert.deepEqual(duplicateClientIdentity(candidate,[a,b],"t1"),[a]);
 assert.deepEqual(duplicateClientIdentity(candidate,[a,b],"t2"),[b]);
 assert.deepEqual(duplicateClientIdentity(candidate,[a,b],"t1","a"),[]);
 assert.deepEqual(duplicateClientIdentity({name:a.name},[a],"t1"),[]);
 assert.deepEqual(duplicateClientIdentity({...candidate,address:{country:"Angola"}},[a],"t1"),[]);
 for(const raw of ["","123","11111111111","ABC12345678909"])assert.equal(declaredIdentityKey({tax_id:raw,address:{country:"BR"}}),null);
});
test("create project using exact client UUID; fail closed on foreign tenant or missing selection",()=>{
 const input={editingId:null,existingClientId:null,clients:[a,b],tenantId:"t1"};
 assert.deepEqual(projectClientFields({...input,selectedClientId:"a"}),{client_id:"a",client:"Cliente A"});
 assert.throws(()=>projectClientFields({...input,selectedClientId:"b"}));
 assert.throws(()=>projectClientFields({...input,selectedClientId:""}));
 assert.throws(()=>projectClientFields({...input,selectedClientId:a.name}));
});
test("preserve linked and legacy project identity on ordinary edits; explicit link only for unlinked",()=>{
 const input={editingId:"proj",clients:[a,b],tenantId:"t1"};
 assert.deepEqual(projectClientFields({...input,existingClientId:"a",selectedClientId:"b"}),{});
 assert.deepEqual(projectClientFields({...input,existingClientId:null,selectedClientId:""}),{});
 assert.deepEqual(projectClientFields({...input,existingClientId:null,selectedClientId:"a"}),{client_id:"a",client:a.name});
});
test("project counts require full matching tenant and confirmed client ID; no name fallback",()=>{
 const linked={client_id:"a",tenant_id:"t1"},legacy={client:"Cliente A",tenant_id:"t1",client_id:null};
 assert.equal(confirmedClientLink(linked,a,"t1"),true);
 assert.equal(confirmedClientLink(legacy,a,"t1"),false);
 assert.equal(confirmedClientLink({...linked,tenant_id:"t2"},a,"t1"),false);
 assert.deepEqual(linkCounts([linked,legacy],"t1",[a]),{total:2,linked:1,unlinked:1,invalid:0});
 assert.equal(linkCounts([linked,b],"t1",[a]),null);
 assert.equal(linkCounts([linked],"t1",[b]),null);
 assert.equal(linkCounts(null,"t1",[a]),null);
 assert.equal(linkCounts([],"t1",null),null);
 assert.deepEqual(linkCounts([{...linked,client_id:"outside"}],"t1",[a]),{total:1,linked:0,unlinked:1,invalid:1});
 assert.deepEqual(linkCounts([],"t1",[a]),{total:0,linked:0,unlinked:0,invalid:0});
});