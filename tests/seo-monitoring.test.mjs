import test from "node:test";
import assert from "node:assert/strict";
import { changedFields, estimateImpact, robotsAllowed } from "../supabase/functions/growth-admin-api/seo-monitor-model.mjs";

test("crawler obeys matching robots group, surgical allows and wildcard end matches",()=>{
  const rules="User-agent: *\nDisallow: /\nUser-agent: ATRStudioSEO\nDisallow: /private/*\nAllow: /private/public$";
  assert.equal(robotsAllowed(rules,"/"),true);
  assert.equal(robotsAllowed(rules,"/private/draft"),false);
  assert.equal(robotsAllowed(rules,"/private/public"),true);
  assert.equal(robotsAllowed(rules,"/private/public/extra"),false);
  assert.equal(robotsAllowed("User-agent: *\nDisallow: /", "/"),false);
});

test("page diff records fields removed from later observations",()=>{
  assert.deepEqual(changedFields({ title:"Antigo", blocked:false }, {blocked:true}),["title","blocked"]);
  assert.deepEqual(changedFields({ text:{hash:"a",words:10}}, {text:{words:10,hash:"a"}}),[]);
});

test("impact waits for finalized data, isolates channels and requires comparable controls",()=>{
  const observation={url:"https://example.com/target",observed_at:"2026-11-01T12:30:00Z"};
  const controls=["one","two","three"].map(name=>"https://example.com/"+name);
  const points=[];
  for(let offset=-28;offset<=14;offset++){
    if(offset===0)continue;
    const date=new Date(Date.parse("2026-11-01T00:00:00Z")+offset*86400000).toISOString().slice(0,10);
    for(const url of [observation.url,...controls])points.push({
      channel:"web",date,url,clicks:url===observation.url&&offset>0?30:10,
    });
  }
  const params={observation,points,channel:"web",completeThrough:"2026-11-15",unstableUrls:[]};
  assert.equal(estimateImpact({...params,completeThrough:"2026-11-14"}).status,"measuring");
  assert.equal(estimateImpact({...params,channel:"image"}).status,"insufficient");
  assert.equal(estimateImpact({...params,unstableUrls:controls.slice(0,1)}).status,"insufficient");
  const estimate=estimateImpact(params);
  assert.equal(estimate.status,"increase");
  assert.equal(estimate.expected,140);
  assert.equal(estimate.observed,420);
  assert.equal(estimate.controls,3);
});
