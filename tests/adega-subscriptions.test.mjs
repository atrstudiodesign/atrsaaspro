import assert from "node:assert/strict";
import test from "node:test";
import { makeHandler } from "../frontend/api/adega-subscriptions.mjs";
const env={SUPABASE_URL:"https://saas.example.test",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"service",ADEGA_PUBLIC_API_KEY:"public",ADEGA_COMERCIAL_READER_TOKEN:"server-secret"};
async function run({method="GET",auth="Bearer fixture-auth-token-123",owner=true,superAdmin=true,sourceError=false}={}) {
 const calls=[],out={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(data){this.data=data;return this}};
 const handler=makeHandler(env,async(url,opts)=>{
  calls.push([url,opts]);
  if(url.includes("/auth/v1/"))return Response.json({id:"7a3073ac-21b3-42d3-8988-135d3928aa31",email:owner?"tramposshop@gmail.com":"other@example.test",email_confirmed_at:"2026-01-01"});
  if(url.includes("/profiles"))return Response.json([{is_super_admin:superAdmin,role:"owner"}]);
  if(sourceError)return Response.json({}, {status:500});
  return Response.json({source:"ADEGA_PRO",subscriptions:[],sellers:[],received:{amount:null,pendingLinks:2},forecast:[]});
 });
 await handler({method,headers:{authorization:auth}},out);return {calls,out};
}
test("read-only bridge denies anonymous, non-owner, non-admin and write requests",async()=>{
 assert.equal((await run({auth:""})).out.code,401);
 assert.equal((await run({method:"POST"})).out.code,405);
 for(const opts of [{owner:false},{superAdmin:false}]){const {calls,out}=await run(opts);assert.equal(out.code,403);assert.ok(!calls.some(([url])=>url.includes("adega_snapshot")));}
});
test("returns known data only to the owner; source secret never leaves server response",async()=>{
 const {calls,out}=await run();
 assert.equal(out.code,200);assert.equal(out.headers["Cache-Control"],"private, no-store");
 assert.equal(calls.length,3);assert.equal(calls[2][1].body,'{"p_token":"server-secret"}');
 assert.ok(!JSON.stringify(out.data).includes("server-secret"));
 assert.equal(out.data.received.amount,null);
 assert.equal((await run({sourceError:true})).out.code,502);
});

test("the Command Center uses real Adega data and honest states on other system tabs", async()=>{
 const {readFileSync}=await import("node:fs");
 const panel=readFileSync(new URL("../frontend/src/features/super-admin/CommandCenterProducts.jsx",import.meta.url),"utf8");
 const page=readFileSync(new URL("../frontend/src/pages/SuperAdmin.jsx",import.meta.url),"utf8");
 assert.match(panel,/useState\("adega"\)/);
 assert.match(panel,/selected==="adega"&&<AdegaSubscriptionPanel\/>/);
 assert.match(panel,/selected==="saas"&&saasOverview/);
 assert.match(page,/heading=\{<CommandCenterHeading\/>\} saasOverview=\{saasOverview\}/);
 assert.match(panel,/<NotConnected product="Bella PDV Pro"\/>/);
 assert.match(panel,/selected==="atros"&&<OsCommandPanel\/>/);
 assert.match(page,/Command center[\s\S]*canManageVercel\s*\? <CommandCenterProducts/);
});
