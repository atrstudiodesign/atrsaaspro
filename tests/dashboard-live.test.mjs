import assert from "node:assert/strict";
import {test} from "node:test";
import {createChangeBatch,dashboardRealtimeUrl,subscribeDashboardChanges} from "../frontend/src/features/operations-dashboard/dashboard-live.js";

test("targets only the configured Supabase host using an encrypted WebSocket",()=>{
  assert.equal(dashboardRealtimeUrl("https://example.supabase.co/functions/v1"),"wss://example.supabase.co/realtime/v1");
  assert.equal(dashboardRealtimeUrl("http://example.supabase.co/functions/v1"),null);
  assert.equal(dashboardRealtimeUrl("https://example.supabase.co/gateway"),null);
});

test("coalesces events and never schedules Google requests",async()=>{
  const seen=[];
  const batch=createChangeBatch(keys=>seen.push(keys),5);
  batch.queue(["tasks","business","tasks"]);
  batch.queue(["clients","tasks","history"]);
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(seen,[["tasks","clients"]]);
  batch.queue(["projects"]);batch.cancel();
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(seen,[["tasks","clients"]]);
});

test("subscribes only to permitted private sources and catches up after a reconnect",async()=>{
  const channels=[],requests=[],states=[],closed=[];
  const client={
    channel(topic,options){
      const entry={topic,options};
      channels.push(entry);
      return {
        on(kind,filter,receive){Object.assign(entry,{kind,filter,receive});return this;},
        subscribe(status){entry.status=status;return this;},
      };
    },
    async removeAllChannels(){closed.push("removed");},
    disconnect(){closed.push("disconnected");},
  };
  const stop=subscribeDashboardChanges(client,"tenant-a",["tasks","tasks","projects","ads"],keys=>requests.push(keys),mode=>states.push(mode));
  assert.deepEqual(channels.map(x=>[x.topic,x.options,x.kind,x.filter]),["tasks","projects"].map(key=>[`atr-dashboard:tenant-a:${key}`,{config:{private:true}},"broadcast",{event:"changed"}]));
  channels[0].status("SUBSCRIBED");
  channels[1].status("SUBSCRIBED");
  channels[0].receive({payload:{ignored:true}});
  channels[0].status("CHANNEL_ERROR");
  channels[0].status("SUBSCRIBED");
  assert.deepEqual(states,["fallback","live","fallback","live"]);
  assert.deepEqual(requests,[["tasks"],["projects"],["tasks"],["tasks"]]);
  stop();
  channels[1].receive();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(requests.length,4);
  assert.deepEqual(closed,["removed","disconnected"]);
});
