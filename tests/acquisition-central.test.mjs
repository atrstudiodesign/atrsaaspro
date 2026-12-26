import {test} from "node:test";
import assert from "node:assert/strict";
import {ATR_TENANT,ATR_SITE,ATR_GSC,ATR_GA4,centralSite,parseEventReport,buildAcquisitionSummary} from "../supabase/functions/growth-admin-api/acquisition-model.mjs";
const site={tenant_id:ATR_TENANT,domain:ATR_SITE,status:"active",gsc_property:ATR_GSC,ga4_property:ATR_GA4,monitor_config:{scheduled:true}};
const now=Date.parse("2026-12-25T08:00:00Z");
test("strict tenant, domain and property scope",()=>{
 assert.equal(centralSite(ATR_TENANT,site),true);
 assert.equal(centralSite("other",site),false);
 for(const changed of [{domain:"https://example.com/"},{ga4_property:"1"},{gsc_property:"sc-domain:example.com"},{status:"paused"}])assert.equal(centralSite(ATR_TENANT,{...site,...changed}),false);
 assert.equal(buildAcquisitionSummary({site:{...site,tenant_id:"other"}}),null);
});
test("actual event rows separated, absent or suppressed values never invented",()=>{
 assert.deepEqual(parseEventReport({rows:[{dimensionValues:[{value:"whatsapp_open"}],metricValues:[{value:"2"}]}]}),{generate_lead:null,lead_saved:null,whatsapp_open:2});
 assert.equal(parseEventReport({rows:[],metadata:{subjectToThresholding:true}}),null);
 assert.equal(parseEventReport({rows:[{dimensionValues:[{value:"other"}],metricValues:[{value:"1"}]}]}),null);
});
test("respects actual collection periods, no duplicate aggregation, no PII",()=>{
 const monitor={property:ATR_GSC,site_domain:ATR_SITE,collected_at:"2026-12-24T06:00:00Z",channels:{
  web:{status:"ok",completeThrough:"2026-12-22",daily:[{date:"2026-11-01",clicks:100,impressions:100},{date:"2026-12-21",clicks:3,impressions:20},{date:"2026-12-22",clicks:0,impressions:2}]},
  analytics:{status:"ok",property:ATR_GA4,host:"atrstudio.com.br",period:{start:"2026-11-23",end:"2026-12-22"},sessions:20,views:30,users:15},
  events:{status:"ok",property:ATR_GA4,host:"atrstudio.com.br",period:{start:"2026-11-23",end:"2026-12-22"},counts:{whatsapp_open:2,generate_lead:1,lead_saved:1}},
  indexation:{status:"ok",url:ATR_SITE,verdict:"PASS",last_crawl:"2026-12-23T00:00:00Z"}
 }};
 const result=buildAcquisitionSummary({site,monitor,run:{status:"complete",created_at:"2026-12-25T07:00:00Z"},observations:[{alerts:["404"],other:"secret"},{alerts:[]}],crmCount:0,now});
 assert.equal(result.search.clicks,3);assert.equal(result.search.impressions,22);assert.equal(result.analytics.sessions,20);
 assert.equal(result.analytics.events.generate_lead,1);assert.equal(result.analytics.events.whatsapp_open,2);assert.equal(result.crm.site_records,0);assert.equal(result.crm.bridge_status,"not_verified");
 assert.equal(result.audit.alerts,1);assert.equal(result.indexation.verdict,"PASS");assert(!JSON.stringify(result).includes("secret"));
 const other=buildAcquisitionSummary({site,monitor:{...monitor,property:"wrong"},now});
 assert.equal(other.search.clicks,null);assert.equal(other.analytics.sessions,null);assert.equal(other.audit.checked_pages,0);
 const duplicate=buildAcquisitionSummary({site,monitor:{...monitor,channels:{...monitor.channels,web:{...monitor.channels.web,daily:[...monitor.channels.web.daily,monitor.channels.web.daily[1]]}}},now});
 assert.equal(duplicate.search.clicks,null);
});
test("manual fallback is marked and stale state is honest",()=>{
 const result=buildAcquisitionSummary({site:{...site,google_data:{checked_at:"2026-12-20T01:00:00Z",sources:{analytics:{status:"ok",property:ATR_GA4,host:"atrstudio.com.br",sessions:10}}}},now});
 assert.equal(result.analytics.sessions,10);assert.equal(result.analytics.automatic,false);assert.equal(result.analytics.events,null);assert.equal(result.search.stale,true);assert.equal(result.crm.site_records,null);
});

test("bridge must have fresh successful execution and review totals",()=>{const r=buildAcquisitionSummary({site,bridge:{enabled:true,last_success_at:"2026-12-25T07:55:00Z"},receiptCount:2,reviewCount:1,now});assert.equal(r.crm.bridge_status,"active");assert.equal(r.crm.review,1);assert.equal(buildAcquisitionSummary({site,bridge:{enabled:true,last_success_at:"2026-12-24T00:00:00Z"},now}).crm.bridge_status,"stale");assert.equal(buildAcquisitionSummary({site,bridge:{enabled:true,last_error:"not shown"},now}).crm.bridge_status,"error");});
import {OS_SITE,OS_GA4,OS_HOST,OS_EVENTS,centralOs,buildOsSummary} from "../supabase/functions/growth-admin-api/acquisition-model.mjs";
const os={...site,domain:OS_SITE,ga4_property:OS_GA4};
test("OS is isolated from Studio, Bella, other tenants and pre-cutover dates",()=>{
 assert(centralOs(ATR_TENANT,os));assert(!centralSite(ATR_TENANT,os));
 for(const changed of [{tenant_id:"other"},{domain:"https://bellapdvpro.vercel.app/"},{ga4_property:ATR_GA4},{status:"paused"},{gsc_property:"wrong"}])assert.equal(buildOsSummary({...os,...changed},null,now),null);
 const monitor={property:ATR_GSC,site_domain:OS_SITE,collected_at:"2026-12-25T07:30:00Z",channels:{events:{status:"ok",property:OS_GA4,host:OS_HOST,period:{start:"2026-12-25",end:"2026-12-25"},counts:{page_view:4,whatsapp_open:1,generate_lead:null,sign_up:null,other:20}}}};
 const r=buildOsSummary(os,monitor,now);
 assert.equal(r.events.page_view,4);assert.equal(r.events.whatsapp_open,1);assert.equal(r.events.generate_lead,null);assert.equal(r.stale,false);assert.equal(r.events.other,undefined);
 for(const extra of [{property:ATR_GA4},{host:"atrstudio.com.br"},{period:{start:"2026-12-24",end:"2026-12-25"}}])assert.equal(buildOsSummary(os,{...monitor,channels:{events:{...monitor.channels.events,...extra}}},now).events,null);
 assert.equal(buildOsSummary(os,{...monitor,site_domain:ATR_SITE},now).events,null);
 assert.equal(buildOsSummary(os,{...monitor,collected_at:"2026-12-24T07:30:00Z"},now).stale,true);
 assert.deepEqual(parseEventReport({rows:[{dimensionValues:[{value:"begin_signup"}],metricValues:[{value:"1"}]}]},OS_EVENTS),{page_view:null,whatsapp_open:null,trial_cta_click:null,begin_signup:1,sign_up:null,generate_lead:null});
});

import {OS_STREAM,buildOsRealtime} from "../supabase/functions/growth-admin-api/acquisition-model.mjs";
test("live window is scoped to exact OS stream, no totals invented",()=>{
 const result={checked_at:"2026-12-25T07:45:00Z",sources:{events:{status:"ok",property:OS_GA4,stream:OS_STREAM,window_minutes:30,counts:{page_view:4,sign_up:null,secret:100}}}};
 const r=buildOsRealtime(os,result);assert.equal(r.events.page_view,4);assert.equal(r.events.sign_up,null);assert.equal(r.events.secret,undefined);
 for(const extra of [{property:ATR_GA4},{stream:"wrong"},{window_minutes:60}])assert.equal(buildOsRealtime(os,{...result,sources:{events:{...result.sources.events,...extra}}}).events,null);
 assert.equal(buildOsRealtime({...os,tenant_id:"other"},result),null);
});

test("exact-host Search Console series is chronological, aggregate only and rejects foreign scope",()=>{
 const monitor={property:ATR_GSC,site_domain:ATR_SITE,collected_at:"2026-12-25T06:00:00Z",channels:{web:{status:"ok",completeThrough:"2026-12-20",daily:[{date:"2026-12-23",clicks:3,impressions:9,private_field:"secret"},{date:"2026-12-20",clicks:0,impressions:2}]}}};
 const r=buildAcquisitionSummary({site,monitor,now});
 assert.deepEqual(r.search.daily,[{date:"2026-12-20",clicks:0,impressions:2},{date:"2026-12-23",clicks:3,impressions:9}]);
 assert.equal(r.search.daily_through,"2026-12-23");
 assert.equal(r.search.clicks,3);
 assert(!JSON.stringify(r.search).includes("secret"));
 assert.deepEqual(buildAcquisitionSummary({site,monitor:{...monitor,site_domain:OS_SITE},now}).search.daily,[]);
 const bad={...monitor,channels:{web:{...monitor.channels.web,daily:[...monitor.channels.web.daily,monitor.channels.web.daily[0]]}}};
 assert.deepEqual(buildAcquisitionSummary({site,monitor:bad,now}).search.daily,[]);
});

import {canReadAssetContext,assetSiteScope,buildScopedAssetSites} from "../supabase/functions/growth-admin-api/acquisition-model.mjs";
test("asset reports require ATR owner/admin plus CRM and exact asset/client link",()=>{
 const owner={tenant_id:ATR_TENANT,role:"owner"};
 assert(canReadAssetContext(owner,true));assert(!canReadAssetContext(owner,false));
 assert(!canReadAssetContext({...owner,role:"client"},true));assert(!canReadAssetContext({...owner,tenant_id:"other"},true));
 const clientId="11111111-1111-1111-1111-111111111111";
 const otherId="22222222-2222-2222-2222-222222222222";
 assert.equal(assetSiteScope("client","invalid"),null);assert.equal(assetSiteScope("studio"),null);assert.equal(assetSiteScope("saas",clientId),null);
 const saas={...site,id:"site",client_id:null,domain:"https://saas.atrstudio.com.br/",ga4_property:"554571461",google_data:{host:"saas.atrstudio.com.br",checked_at:"2026-12-01T06:00:00Z",other:"secret",sources:{analytics:{status:"ok",property:"554571461",host:"saas.atrstudio.com.br",period:{start:"2026-11-01",end:"2026-11-30"},sessions:0,views:10,users:2,detail:"secret"}}}};
 const client={...saas,id:"clientSite",domain:"https://client.test/",client_id:clientId};
 const rows=[saas,site,client,{...client,id:"other",client_id:otherId},{...saas,id:"foreign",tenant_id:"other"},{...saas,id:"mislinked",client_id:clientId}];
 const selected=buildScopedAssetSites(ATR_TENANT,assetSiteScope("saas"),rows);
 assert.equal(selected.length,1);assert.equal(selected[0].id,"site");assert.equal(selected[0].google_data.sources.analytics.sessions,0);assert(!JSON.stringify(selected).includes("secret"));
 const linked=buildScopedAssetSites(ATR_TENANT,assetSiteScope("client",clientId),rows);
 assert.deepEqual(linked.map(r=>r.id),["clientSite"]);
 assert.deepEqual(linked[0].google_data.sources,{}); // report belonged to SaaS, not client host
 assert.deepEqual(buildScopedAssetSites("other",assetSiteScope("saas"),rows),[]);
});
