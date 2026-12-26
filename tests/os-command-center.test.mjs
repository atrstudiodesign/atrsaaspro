import {test} from "node:test";
import assert from "node:assert/strict";
import {makeHandler} from "../frontend/api/os-command-center.mjs";
const owner="3137dca3-ea84-4ef8-a78e-f8390800a843",tenant="d400a7f3-caa7-49f8-821d-0ead9302612b";
const env={SUPABASE_URL:"https://yieztrbgvkzfcghaqfcs.supabase.co",SUPABASE_ANON_KEY:"fixture",SUPABASE_SERVICE_ROLE_KEY:"fixture-service"};
const keys=["companies_registered","companies_enabled","subscription_records","companies_with_subscription","ambiguous_companies","unlinked_records","active_status","trialing_status","trial_valid","past_due_status","canceled_status","suspended_status"];
const fixture={source:"ATR_OS",project:"akcmkokhfolwtiofcagj",status:"ok",checked_at:"2026-12-26T16:00:00Z",...Object.fromEntries(keys.map(k=>[k,0])),secret:"never return"};
const request={method:"GET",headers:{authorization:"Bearer fixture.token.1234567890"}};
const actor={id:owner,email:"tramposshop@gmail.com",email_confirmed_at:"2026-01-01"};
const profile={id:owner,is_super_admin:true,role:"owner",active_tenant_id:tenant};
const res=()=>({headers:{},code:0,body:null,setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(x){this.body=x;return this;}});
function fetchMock({auth=actor,record=profile,allow=true,payload=fixture}={}){
 const calls=[];const fetcher=async(url,opts)=>{
  calls.push({url,opts});
  if(url.endsWith("/auth/v1/user"))return Response.json(auth);
  if(url.includes("/profiles?"))return Response.json([record]);
  if(url.endsWith("/api_rate_allow"))return Response.json(allow);
  assert.match(url,/^https:\/\/akcmkokhfolwtiofcagj\.supabase\.co\/functions\/v1\/atr-saas-command-center$/);
  assert.equal(opts.redirect,"error");assert.equal(opts.headers.Authorization,request.headers.authorization);
  assert.deepEqual(Object.keys(opts.headers),["Authorization"]);
  return Response.json(payload);
 };return {calls,fetcher};
}
test("only the exact owner and active ATR tenant may reach ATR OS source",async()=>{
 let m=fetchMock();let r=res();await makeHandler(env,m.fetcher)({method:"GET",headers:{}},r);assert.equal(r.code,401);assert.equal(m.calls.length,0);
 for(const record of [{...profile,role:"client"},{...profile,is_super_admin:false},{...profile,active_tenant_id:"other"},{...profile,id:"other"}]){
   m=fetchMock({record});r=res();await makeHandler(env,m.fetcher)(request,r);assert.equal(r.code,403);assert.equal(m.calls.length,2);
 }
 m=fetchMock({auth:{...actor,id:"other"}});r=res();await makeHandler(env,m.fetcher)(request,r);assert.equal(r.code,403);assert.equal(m.calls.length,1);
});
test("rate limit blocks before forwarding and narrow payload has no PII or revenue",async()=>{
 let m=fetchMock({allow:false});let r=res();await makeHandler(env,m.fetcher)(request,r);assert.equal(r.code,429);assert.equal(m.calls.length,3);
 m=fetchMock();r=res();await makeHandler(env,m.fetcher)(request,r);assert.equal(r.code,200);assert.match(r.headers["Cache-Control"],/no-store/);assert.equal(r.body.active_status,0);assert.equal(r.body.secret,undefined);assert.equal(r.body.revenue,undefined);
 for(const payload of [{...fixture,source:"BELLA"},{...fixture,project:"wrong"},{...fixture,trial_valid:1},{...fixture,active_status:-1}]){
  m=fetchMock({payload});r=res();await makeHandler(env,m.fetcher)(request,r);assert.equal(r.code,502);
 }
});
