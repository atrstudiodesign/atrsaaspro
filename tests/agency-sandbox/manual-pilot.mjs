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

const [owner,manager,impostor]=await Promise.all(["owner","super-admin","other-admin"].map(newLogin));
sql(`
insert into public.tenants values (:'a','active'),(:'b','active');
insert into public.profiles values
 (:'owner','fixture-owner@example.com',false,:'a'),
 (:'manager','tramposshop@gmail.com',true,:'a'),
 (:'impostor','fixture-admin@example.com',true,:'b');
insert into public.tenant_memberships values (:'a',:'owner','owner',true);
`,{a:tenantA,b:tenantB,owner:owner.id,manager:manager.id,impostor:impostor.id});
const admin="/functions/v1/agency-manual-admin?tenant=";
const access="/functions/v1/agency-access";
const p=admin+tenantA;
const expiry=new Date(Date.now()+3600000).toISOString();
const grant={command:"grant",version:"none",reason:"verified_request",expiry};
assert.equal((await http(p)).status,401);
assert.equal((await http(p,{auth:owner.token})).status,403);
assert.equal((await http(p,{auth:impostor.token})).status,403);
assert.equal((await http(admin+tenantB,{auth:manager.token})).status,404);
assert.equal((await http(admin+tenantB,{auth:manager.token,method:"POST",data:grant})).status,404);
assert.equal((await http(p+"&tenant="+tenantA,{auth:manager.token})).status,400);
assert.equal((await http(access,{auth:owner.token})).status,403);
const current=await http(p,{auth:manager.token});
assert.equal(current.status,200);assert.equal(current.body.version,"none");
assert.match(current.cache??"",/no-store/i);assert.match(current.vary??"",/Authorization/i);
assert.equal((await http(p,{auth:manager.token,method:"POST",data:{...grant,expiry:new Date(Date.now()+366*86400000).toISOString()}})).status,400);
const granted=await http(p,{auth:manager.token,method:"POST",data:grant});
assert.equal(granted.status,200);assert.equal(granted.body.tenant_id,tenantA);
assert.equal((await http(p,{auth:manager.token,method:"POST",data:grant})).status,409);
assert.equal((await http(access,{auth:owner.token})).status,200);
const revoked=await http(p,{auth:manager.token,method:"POST",data:{command:"revoke",version:granted.body.version,reason:"end_access"}});
assert.equal(revoked.status,200);
assert.equal((await http(access,{auth:owner.token})).status,403);
assert.equal(sql("select count(*) from public.audit_logs where tenant_id=:'t' and action in ('agency.manual.grant','agency.manual.revoke')",{t:tenantA}),"2");
assert.equal(sql("select count(*) from public.audit_logs where tenant_id=:'t'",{t:tenantB}),"0");
assert.equal(sql("select count(*) from public.subscriptions"),"0");
console.log("PASS: canonical Super Admin only, exact ATR tenant, no global mode, no billing, optimistic version, bounded expiry, grant/revoke plus audit.");
