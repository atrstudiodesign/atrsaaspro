export const operationalPaths = Object.freeze({clients:"/clients",projects:"/projects",tasks:"/tasks"});
export const fallbackInterval = 30_000;
export const changeDelay = 250;

export function createChangeBatch(run, delay=changeDelay) {
  const pending = new Set();
  let timer;
  return {
    queue(keys) {
      for (const key of keys) if (Object.hasOwn(operationalPaths,key)) pending.add(key);
      if (!pending.size || timer !== undefined) return;
      timer=setTimeout(()=>{
        timer=undefined;
        const next=[...pending];
        pending.clear();
        run(next);
      },delay);
    },
    cancel() {
      clearTimeout(timer);timer=undefined;
      pending.clear();
    },
  };
}

export function dashboardRealtimeUrl(functionsBase) {
  const origin=new URL(functionsBase);
  if(origin.protocol!=="https:" || !origin.pathname.endsWith("/functions/v1")) return null;
  return `wss://${origin.host}/realtime/v1`;
}

export function subscribeDashboardChanges(client, scope, keys, onKeys, onState) {
  const permitted=[...new Set(keys)].filter(key=>Object.hasOwn(operationalPaths,key));
  const listening=new Set();
  let closed=false;
  for(const key of permitted){
    client.channel(`atr-dashboard:${scope}:${key}`,{config:{private:true}})
      .on("broadcast",{event:"changed"},()=>{
        if(!closed)onKeys([key]);
      })
      .subscribe(status=>{
        if(closed)return;
        if(status==="SUBSCRIBED"){
          listening.add(key);
          // Catch changes between the initial data request and joining/rejoining.
          onKeys([key]);
        } else {
          listening.delete(key);
        }
        onState(listening.size===permitted.length?"live":"fallback");
      });
  }
  return ()=>{
    closed=true;
    void client.removeAllChannels().catch(()=>{}).finally(()=>client.disconnect());
  };
}
