import test from "node:test";
import assert from "node:assert/strict";
import rt from "../frontend/server/assistant-ai/realtime.cjs";
const cfg=rt.config({ATR_REALTIME_ENABLED:"true",ATR_REALTIME_API_KEY:"test-not-a-real-key",ATR_REALTIME_MODEL:"gpt-realtime",ATR_REALTIME_MAX_DAILY_CALLS:"1"});
const sdp="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n";
test("Realtime is disabled without explicit flag, separate key, valid model and quota",async()=>{
 assert.equal(rt.config({}).enabled,false);
 for(const env of [{ATR_REALTIME_ENABLED:"true",OPENAI_API_KEY:"unrelated"},{ATR_REALTIME_ENABLED:"true",ATR_REALTIME_API_KEY:"test",ATR_REALTIME_MODEL:"gpt-realtime",ATR_REALTIME_MAX_DAILY_CALLS:"0"}])assert.equal(rt.config(env).enabled,false);
 let calls=0;await assert.rejects(rt.startCall({cfg:{enabled:false},sdp,userId:"test",fetcher:async()=>{calls++;}}));assert.equal(calls,0);
});
test("server forwards only a valid SDP and bounded, non-writing tool configuration",async()=>{
 let calls=0;
 const output=await rt.startCall({cfg,sdp,userId:"test-owner",fetcher:async(url,options)=>{
  calls++;assert.equal(url,"https://api.openai.com/v1/realtime/calls");assert.equal(options.headers.Authorization,"Bearer test-not-a-real-key");
  assert.notEqual(options.headers["OpenAI-Safety-Identifier"],"test-owner");
  assert.equal(options.body.get("sdp"),sdp);
  const session=JSON.parse(options.body.get("session"));
  assert.equal(session.type,"realtime");assert.equal(session.audio.output.voice,"marin");assert.equal(session.audio.input.turn_detection.interrupt_response,true);
  assert.equal(session.tools.some(t=>t.name==="prepare_record"),true);assert.equal(session.tools.some(t=>/execute|delete|write|send|charge/.test(t.name)),false);
  assert.equal(JSON.stringify(session).includes("test-not-a-real-key"),false);
  return new Response(sdp,{status:200,headers:{Location:"/v1/realtime/calls/rtc_fixture"}});
 }});
 assert.equal(calls,1);assert.equal(output.id,"rtc_fixture");assert.equal(output.answer,sdp);
});
test("invalid SDP and invalid call IDs cannot reach the provider",async()=>{
 let calls=0;const fetcher=async()=>{calls++;throw Error("must not be reached");};
 await assert.rejects(rt.startCall({cfg,sdp:"not SDP",userId:"test",fetcher}));
 await assert.rejects(rt.hangup(cfg.key,"../../other",fetcher));
 assert.equal(calls,0);
});
test("hangup uses scoped call path",async()=>{
 await rt.hangup(cfg.key,"rtc_fixture",async(url,options)=>{assert.equal(url,"https://api.openai.com/v1/realtime/calls/rtc_fixture/hangup");assert.equal(options.method,"POST");return new Response(null,{status:204});});
});
