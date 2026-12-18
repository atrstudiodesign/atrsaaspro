// Run only in an isolated, in-memory PGlite database. No service credentials are read.
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
const dependency=process.env.PGLITE_MODULE;
if(!dependency)throw new Error("Set PGLITE_MODULE to the local path of the PGlite ESM entry point (dist/index.js).");
const {PGlite}=await import(pathToFileURL(dependency).href);
const db=new PGlite();
const [tenantA,tenantB,ownerA,ownerB,client]=[1,2,3,4,5].map(i=>"00000000-0000-4000-8000-00000000000"+i);
await db.exec(
 "create role anon; create role authenticated; create role service_role;"+
 "create table public.tenants(id uuid primary key);"+
 "create table public.profiles(id uuid primary key,is_super_admin boolean default false);"+
 "create table public.super_admins(user_id uuid primary key);"+
 "create table public.tenant_memberships(tenant_id uuid,user_id uuid,role text,is_active boolean,primary key(tenant_id,user_id));"
);
await db.query("insert into public.tenants(id) values ($1),($2)",[tenantA,tenantB]);
await db.query("insert into public.profiles(id) values ($1),($2),($3)",[ownerA,ownerB,client]);
await db.query("insert into public.tenant_memberships values ($1,$2,'owner',true),($3,$4,'owner',true),($1,$5,'client',true)",[tenantA,ownerA,tenantB,ownerB,client]);
await db.exec(await readFile(new URL("../supabase/migrations/20261218130800_prospecting_panel.sql",import.meta.url),"utf8"));
async function one(query,params){const r=await db.query(query,params);return r.rows[0].value;}
async function snapshot(t){return one("select public.prospecting_snapshot_v1($1) as value",[t]);}
async function apply(t,u,action,records,tag=null){return one("select public.prospecting_apply_v1($1,$2,$3,$4::jsonb,$5) as value",[t,u,action,JSON.stringify(records),tag]);}
const post=(id,title,natural=null)=>({kind:"posts",id,natural,record:{title}});
const metric=(followers)=>({kind:"metrics",id:"metric-2026-12-18",record:{date:"2026-12-18",followers}});
const result=await one("select jsonb_build_object('anon',has_function_privilege('anon','public.prospecting_snapshot_v1(uuid)','EXECUTE'),'auth',has_function_privilege('authenticated','public.prospecting_apply_v1(uuid,uuid,text,jsonb,text)','EXECUTE'),'table',has_table_privilege('authenticated','public.prospecting_records','SELECT'),'service',has_function_privilege('service_role','public.prospecting_apply_v1(uuid,uuid,text,jsonb,text)','EXECUTE'),'rls',(select relrowsecurity from pg_class where oid='public.prospecting_records'::regclass)) as value");
assert.deepEqual(result,{anon:false,auth:false,table:false,service:true,rls:true});
assert.equal((await apply(tenantA,ownerA,"seed",[post("p1","semente","instagram:fixture")],"seed")).applied,1);
assert.equal((await apply(tenantA,ownerA,"upsert",[post("p1","manual","instagram:fixture")])).record.title,"manual");
assert.equal((await apply(tenantA,ownerA,"seed",[post("p1","sobrescrita","instagram:fixture")],"seed")).alreadyImported,true);
assert.equal((await apply(tenantA,ownerA,"seed",[post("p1","sobrescrita","instagram:fixture")],"next-seed")).protected,1);
assert.equal((await apply(tenantA,ownerA,"sync",[post("ext","externo","instagram:fixture")],"ceu")).protected,1);
assert.equal((await snapshot(tenantA)).posts[0].title,"manual");
assert.deepEqual(await snapshot(tenantB),{});
assert.equal((await apply(tenantB,ownerB,"upsert",[post("p1","outro tenant","instagram:fixture")])).record.title,"outro tenant");
await assert.rejects(apply(tenantA,ownerB,"upsert",[post("p3","forçado")]),e=>e.code==="42501");
await assert.rejects(apply(tenantA,client,"upsert",[post("p3","cliente")]),e=>e.code==="42501");
assert.equal((await apply(tenantA,ownerA,"sync",[metric(100)],"ceu")).applied,1);
assert.equal((await apply(tenantA,ownerA,"sync",[metric(101)],"ceu")).applied,1);
assert.equal((await apply(tenantA,ownerA,"sync",[metric(102)],"another")).protected,1);
await apply(tenantA,ownerA,"upsert",[metric(103)]);
assert.equal((await apply(tenantA,ownerA,"sync",[metric(104)],"ceu")).protected,1);
assert.equal((await snapshot(tenantA)).metrics[0].followers,103);
await apply(tenantA,ownerA,"delete",[{kind:"metrics",id:"metric-2026-12-18"}]);
assert.equal((await apply(tenantA,ownerA,"sync",[metric(105)],"ceu")).protected,1);
assert.equal((await snapshot(tenantA)).metrics,undefined);
await assert.rejects(apply(tenantA,ownerA,"seed",[post("p4","partial"),{kind:"bad",id:"p5",record:{}}],"atomic"),e=>e.code==="22023");
assert.equal((await snapshot(tenantA)).posts.some(p=>p.id==="p4"),false);
assert.equal((await apply(tenantA,ownerA,"seed",[post("p4","atomic")],"atomic")).alreadyImported,false);
await db.query("update public.tenant_memberships set is_active=false where user_id=$1",[ownerA]);
await assert.rejects(apply(tenantA,ownerA,"delete",[{kind:"posts",id:"p1"}]),e=>e.code==="42501");
await db.close();
console.log("Prospecting SQL: private grants, tenant isolation, clients and revoked users, atomic seed, dedup, and manual edits/deletes preserved.");
