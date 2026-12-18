import assert from "node:assert/strict";
import {agencyPilotTenant} from "../../supabase/functions/_shared/agency-pilot-rollout.mjs";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";

if(process.env.GITHUB_ACTIONS!=="true")throw Error("CI disposable environment required");
const {API_URL,DB_URL,ANON_KEY,SERVICE_ROLE_KEY}=JSON.parse(readFileSync(process.argv[2],"utf8"));
const api=new URL(API_URL), db=new URL(DB_URL);
assert.ok(["127.0.0.1","localhost"].includes(api.hostname)&&api.port==="54321");
assert.ok(["127.0.0.1","localhost"].includes(db.hostname)&&db.port==="54322");
assert.ok(ANON_KEY&&SERVICE_ROLE_KEY,"Local credentials missing");
const tenantA=agencyPilotTenant,tenantB="00000000-0000-4000-8000-00000000000b";
const paid="00000000-0000-4000-8000-00000000000c",basic="00000000-0000-4000-8000-00000000000d";
const password=randomBytes(30).toString("base64url")+"!aA1";
async function http(path,{auth,key=ANON_KEY,method="GET",data}={}){
 const r=await fetch(new URL(path,api),{method,headers:{apikey:key,...(auth?{authorization:"Bearer "+auth}:{}),...(data?{"content-type":"application/json"}:{})},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(30000)});
 return {status:r.status,body:await r.json().catch(()=>null),cache:r.headers.get("cache-control"),vary:r.headers.get("vary")};
}
function sql(statement,params={}){
 const args=[DB_URL,"-q","-t","-A","-v","ON_ERROR_STOP=1"];
 for(const [k,v] of Object.entries(params))args.push("-v",k+"="+v);
 try{return execFileSync("psql",args,{input:statement,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();}
 catch(e){throw Error("Could not initialize/verify the disposable database: "+String(e.stderr||"").slice(0,460));}
}
async function newLogin(role){
 const email="agency-"+role+"-"+randomBytes(5).toString("hex")+"@example.com";
 const newUser=await http("/auth/v1/admin/users",{auth:SERVICE_ROLE_KEY,key:SERVICE_ROLE_KEY,method:"POST",data:{email,password,email_confirm:true}});
 assert.ok([200,201].includes(newUser.status)&&newUser.body?.id,role+": could not create synthetic account");
 const login=await http("/auth/v1/token?grant_type=password",{method:"POST",data:{email,password}});
 assert.equal(login.status,200,role+": password login failed");
 assert.equal(login.body?.user?.id,newUser.body.id);
 assert.equal(String(login.body?.access_token).split(".").length,3);
 return {id:newUser.body.id,token:login.body.access_token};
}
const [owner,standard,portal,manager]=await Promise.all(["premium-owner","base-owner","portal-client","super-admin"].map(newLogin));
sql(`
insert into public.tenants values (:'a','active'),(:'b','active');
insert into public.profiles values
 (:'owner','fixture-owner@example.com',false,:'a'),
 (:'standard','fixture-standard@example.com',false,:'b'),
 (:'portal','fixture-client@example.com',false,:'a'),
 (:'manager','tramposshop@gmail.com',true,:'a');
insert into public.tenant_memberships values (:'a',:'owner','owner',true),(:'b',:'owner','owner',true),(:'b',:'standard','owner',true),(:'a',:'portal','client',true);
insert into public.subscription_plans values (:'paid',true,'{"agency_management":true}'),(:'basic',true,'{"all_modules":true}');
insert into public.subscriptions values
 (:'a',:'paid','active',now()-interval '1 day',now()+interval '1 day'),
 (:'b',:'basic','active',now()-interval '1 day',now()+interval '1 day');
`,{a:tenantA,b:tenantB,paid,basic,owner:owner.id,standard:standard.id,portal:portal.id,manager:manager.id});
const check=(token)=>http("/functions/v1/agency-access",{auth:token});
const exact=async (token,status,tenant)=>{
 const r=await check(token);assert.equal(r.status,status,"agency-access");
 if(status===200){assert.deepEqual(r.body,{allowed:true,tenant_id:tenant});assert.match(r.cache??"",/no-store/i);assert.match(r.vary??"",/Authorization/i);}
 else assert.notEqual(r.body?.allowed,true);
};
assert.equal((await check()).status,401);
await exact(owner.token,200,tenantA);
await exact(standard.token,403);
await exact(portal.token,403);
await exact(manager.token,403);
const historyPath="/functions/v1/agency-diagnostic-history?tenant="+tenantA;
const historical=opts=>http(historyPath,opts);
assert.equal((await historical()).status,401);
assert.equal((await historical({auth:portal.token})).status,403);
const emptyHistory=await historical({auth:owner.token});
assert.deepEqual(emptyHistory.body,{records:[]});
assert.equal(emptyHistory.status,200);
assert.match(emptyHistory.cache??"",/no-store/i);
const evaluation={version:1,answers:Array(30).fill(2)};
assert.equal((await historical({auth:owner.token,method:"POST",data:{...evaluation,notes:"Do not store free text"}})).status,400);
const saved=await historical({auth:owner.token,method:"POST",data:evaluation});
assert.equal(saved.status,201);
assert.deepEqual(saved.body.record.scores,[50,50,50,50,50,50]);
assert.deepEqual(Object.keys(saved.body.record).sort(),["created_at","id","questionnaire_version","scores"]);
const loaded=await historical({auth:owner.token});
assert.equal(loaded.status,200);
assert.deepEqual(loaded.body.records,[saved.body.record]);
const directHistory=await http("/rest/v1/agency_diagnostic_history?select=id,scores",{auth:owner.token});
assert.ok([401,403,404].includes(directHistory.status));
const forbidden=await http("/rest/v1/agency_entitlement_grants?select=tenant_id,source",{auth:owner.token});
assert.ok([401,403,404].includes(forbidden.status),"Auth user must not have direct grant-table access");
sql("update public.profiles set current_tenant_id=:'b' where id=:'o'",{b:tenantB,o:owner.id});
await exact(owner.token,403);
const adminOther="/functions/v1/agency-manual-admin?tenant="+tenantB;
assert.equal((await http(adminOther,{auth:manager.token})).status,404);
assert.equal((await historical({auth:owner.token})).status,403);
sql("update public.subscriptions set plan_id=:'paid' where tenant_id=:'b'",{paid,b:tenantB});
await exact(standard.token,200,tenantB);
assert.equal((await http("/functions/v1/agency-diagnostic-history?tenant="+tenantB,{auth:standard.token,method:"POST",data:evaluation})).status,403);
sql("update public.profiles set current_tenant_id=:'a' where id=:'o'; update public.subscriptions set status='inactive' where tenant_id=:'a'",{a:tenantA,o:owner.id});
await exact(owner.token,403);
const adminPath="/functions/v1/agency-manual-admin?tenant="+tenantA;
assert.equal((await http(adminPath,{auth:standard.token})).status,403);
const current=await http(adminPath,{auth:manager.token});
assert.equal(current.status,200);assert.equal(current.body.version,"none");
const granted=await http(adminPath,{auth:manager.token,method:"POST",data:{command:"grant",version:current.body.version,reason:"verified_request",expiry:new Date(Date.now()+3600000).toISOString()}});
assert.equal(granted.status,200);assert.equal(granted.body.tenant_id,tenantA);
await exact(owner.token,200,tenantA);
const revoked=await http(adminPath,{auth:manager.token,method:"POST",data:{command:"revoke",version:granted.body.version,reason:"end_access"}});
assert.equal(revoked.status,200);
await exact(owner.token,403);
sql("update public.subscriptions set status='active' where tenant_id=:'a'",{a:tenantA});
await exact(owner.token,200,tenantA);
assert.equal(sql("select count(*) from public.audit_logs where tenant_id=:'t' and action in ('agency.manual.grant','agency.manual.revoke')",{t:tenantA}),"2");
const clip="/functions/v1/agency-academy-video?lesson=prospeccao";
assert.equal((await http(clip,{auth:portal.token})).status,403);
assert.equal((await http(clip,{auth:standard.token})).status,403);
const response=await fetch(new URL(clip,api),{headers:{apikey:ANON_KEY,authorization:"Bearer "+owner.token}});
assert.equal(response.status,200);
assert.equal(response.headers.get("content-type"),"video/mp4");
assert.match(response.headers.get("cache-control")??"",/private, no-store/);
assert.equal(Buffer.from(await response.arrayBuffer()).toString("ascii",4,8),"ftyp");
const audit=await http("/functions/v1/agency-commercial-audit-ai",{auth:owner.token,method:"POST",data:{confirm:true}});
assert.equal(audit.status,404,"Provider gate must remain disabled");
console.log("PASS: Supabase Auth password sessions; gateway denies missing token; company and role isolation; paid entitlement; manual grant/revoke; same-session company change; no direct grant table; history persists six aggregate scores and rejects other tenants and client portal; AI disabled.");
