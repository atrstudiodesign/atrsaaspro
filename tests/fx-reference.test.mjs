import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {candidateDays,parseBcbClosingCsv,convertedPrice,validateFxQuote,FX_SOURCE,fxSourceUrl} from "../frontend/src/lib/fx-rates.mjs";
import {makeHandler} from "../frontend/api/fx-rates.mjs";
import {PUBLIC_PLAN_PRICES_BRL,FIDELITY_DISCLOSURE} from "../frontend/src/lib/commercial-pricing.mjs";
// Redacted fixture: public BCB 24/12/2026 closing CSV, EUR/USD/AOA only.
// No fabricated production rates, no external network in tests.
const now=new Date("2026-12-27T04:00:00Z");
const day="2026-12-24";
const csv=["24/12/2026;220;A;USD;5,67720000;5,67790000;1,00000000;1,00000000","24/12/2026;635;A;AOA;0,00608700;0,00621900;913,00000000;932,69400000","24/12/2026;978;B;EUR;6,07460000;6,07650000;1,07000000;1,07020000"].join("\n");
const close=()=>parseBcbClosingCsv(csv,day,now);
test("BCB closing midpoint; BRL preserved, AOA is not inverted; date and source unchanged",()=>{
 const q=close();
 assert.equal(q.asOf,day);assert.equal(q.source,FX_SOURCE);
 assert.equal(q.sourceUrl,fxSourceUrl(day));
 assert.equal(convertedPrice(29.90,"BRL",q,now),29.90);
 assert.equal(convertedPrice(29.90,"EUR",q,now).toFixed(2),"4.92");
 assert.equal(convertedPrice(29.90,"USD",q,now).toFixed(2),"5.27");
 assert.equal(Math.round(convertedPrice(29.90,"AOA",q,now)),4859);
 assert.equal(convertedPrice(29.90,"AOA",null,now),null);
});
test("last published business day candidates respect Brasilia and weekend",()=>{
 assert.deepEqual(candidateDays(now).slice(0,3),["2026-12-25","2026-12-24","2026-12-23"]);
});
test("reject missing, duplicate, negative, future, wrong dates, wrong source and stale data",()=>{
 for (const bad of [csv.split("\n").slice(0,2).join("\n"),csv+"\n"+csv.split("\n")[0],csv.replace("0,00608700","-0,00608700"),csv.replace("0,00621900","0,00600000"),csv.replaceAll("24/12/2026","23/12/2026")])assert.throws(()=>parseBcbClosingCsv(bad,day,now));
 assert.throws(()=>parseBcbClosingCsv(csv,day,new Date("2026-12-23T17:00:00Z")));
 assert.throws(()=>parseBcbClosingCsv(csv,day,new Date("2027-01-02T18:00:00Z")));
 assert.equal(validateFxQuote({...close(),sourceUrl:"https://other.invalid"},now),false);
 assert.equal(convertedPrice(29.9,"AOA",close(),new Date("2027-01-05T18:00:00Z")),null);
 assert.equal(convertedPrice(29.9,"GBP",close(),now),null);
});
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},status(v){this.code=v;return this;},json(value){this.body=value;return this;},end(){return this;}}}
test("server caches valid holiday fallback and never accepts external URL parameters",async()=>{
 const called=[];
 const handler=makeHandler({clock:()=>now,fetcher:async(url)=>{called.push(url);return url===fxSourceUrl(day)?{ok:true,text:async()=>csv}:{ok:false};}});
 const a=response();await handler({method:"GET",url:"/api/fx-rates?source=https://evil.invalid"},a);
 assert.equal(a.code,200);assert.equal(a.body.asOf,day);assert.deepEqual(called,[fxSourceUrl("2026-12-25"),fxSourceUrl(day)]);
 const b=response();await handler({method:"GET"},b);assert.deepEqual(b.body,a.body);assert.equal(called.length,2);
 const c=response();await handler({method:"POST"},c);assert.equal(c.code,405);assert.equal(called.length,2);
});
test("CORS only allows official origins; unknown sites receive no CORS; no auth or PII",async()=>{
 let calls=0;
 const h=makeHandler({clock:()=>now,fetcher:async()=>{calls++;return {ok:true,text:async()=>csv};}});
 const pre=response();await h({method:"OPTIONS",headers:{origin:"https://adegapro.vercel.app"}},pre);
 assert.equal(pre.code,204);assert.equal(pre.headers["Access-Control-Allow-Origin"],"https://adegapro.vercel.app");
 assert.equal(pre.headers.Vary,"Origin");assert.equal(pre.headers["Access-Control-Allow-Credentials"],undefined);assert.equal(calls,0);
 const denied=response();await h({method:"GET",headers:{origin:"https://site-forged.invalid"}},denied);
 assert.equal(denied.code,403);assert.equal(denied.headers["Access-Control-Allow-Origin"],undefined);assert.equal(calls,0);
});
test("source failure returns no fabricated quote and backs off",async()=>{
 let count=0;const h=makeHandler({clock:()=>now,fetcher:async()=>{count++;throw Error("offline");}});
 const a=response();await h({method:"GET"},a);assert.equal(a.code,503);assert.equal(a.body.rates,undefined);assert.equal(count,4);
 const b=response();await h({method:"GET"},b);assert.equal(b.code,503);assert.equal(count,4);
});
test("reference-only currency and fidelity guidance in public pages; checkout unchanged",()=>{
 assert.deepEqual(PUBLIC_PLAN_PRICES_BRL,{starter:29.9,pro:49.9,business:79.9});assert.match(FIDELITY_DISCLOSURE,/criação da conta grátis não contrata plano nem fidelidade/);
 const read=name=>readFileSync(new URL("../frontend/src/"+name,import.meta.url),"utf8");
 const landing=read("pages/Landing.jsx"),pricing=read("pages/Pricing.jsx"),reg=read("pages/Register.jsx"),billing=read("pages/Planos.jsx"),cc=read("features/super-admin/CommandCenterProducts.jsx");
 assert.match(landing,/encodeURIComponent\(t.waMessage\(displayPrice\(BASE_PRICE_BRL,"BRL",null,lang\)\)\)/);assert.doesNotMatch(landing,/AwesomeAPI|FALLBACK_RATES/);
 assert.match(pricing,/FIDELITY_DISCLOSURE/);assert.match(reg,/FIDELITY_DISCLOSURE/);
 assert.match(billing,/http.post\("\/billing\/checkout",\{plan_id:plan.id\}\)/);assert.doesNotMatch(billing,/convertedPrice|displayPrice/);
 assert.match(cc,/selected==="adega"&&<AdegaSubscriptionPanel/);assert.match(cc,/selected==="atros"&&<OsCommandPanel/);assert.match(cc,/Ainda não conectado/);assert.match(cc,/PortfolioCurrencyReference/);
});
