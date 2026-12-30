import { useCallback, useEffect, useRef, useState } from "react";
import { http } from "@/lib/api";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";
import {createChangeBatch,dashboardRealtimeUrl,fallbackInterval,operationalPaths,subscribeDashboardChanges} from "./dashboard-live";

const googlePaths = [
  ["diagnostics","/google-insights?mode=diagnostics"],
  ["history","/google-insights?mode=history"],
  ["targets","/google-insights?mode=targets"],
  ["business","/google-insights?mode=business-metrics"],
];

export function useOperations(user,accessToken) {
  const scope = user?.tenant_id || user?.tenant?.id;
  const allowed = permission => Boolean(user?.is_super_admin || user?.effective_permissions?.[permission] === true);
  const clients = allowed("clients.read"), tasks = allowed("tasks.read"), projects = allowed("projects.read");
  const marketing = allowed("crm.read"), taskCreate = tasks && allowed("tasks.write");
  const finance = allowed("finance.read"), support=allowed("support.read");
  const scopeKey=scope?`${scope}:${user?.id}:${Number(clients)}${Number(tasks)}${Number(projects)}${Number(marketing)}${Number(finance)}${Number(support)}`:"";
  const [sources,setSources]=useState({}),[scopeLoaded,setScopeLoaded]=useState("");
  const [secondary,setSecondary]=useState(false),[liveMode,setLiveMode]=useState("initial");
  const [lastOperationalAt,setLastOperationalAt]=useState(null);
  const reloadRef=useRef(null),tokenRef=useRef(accessToken);
  tokenRef.current=accessToken;
  const signedIn=Boolean(accessToken);
  const reload = useCallback(()=>reloadRef.current?.(),[]);
  const refreshOperational = useCallback(keys=>reloadRef.current?.(keys||Object.keys(operationalPaths)),[]);
  useEffect(()=>{
    if(!scopeKey||!signedIn) return;
    let ended=false,activeMode="initial",stopRealtime,lastOperational=0;
    const keys=[...(clients?["clients"]:[]),...(projects?["projects"]:[]),...(tasks?["tasks"]:[])];
    const activeRequests=new Map();
    const init=new AbortController();
    const status=mode=>{if(!ended){activeMode=mode;setLiveMode(mode);}};
    const fetchPaths=entries=>entries.forEach(([key,path])=>{
      activeRequests.get(key)?.abort();
      const controller=new AbortController();
      activeRequests.set(key,controller);
      http.get(path,{signal:controller.signal}).then(({data})=>{
        if(!ended&&!controller.signal.aborted){
          setSources(previous=>({...previous,[key]:{state:"ready",data}}));
          if(Object.hasOwn(operationalPaths,key))setLastOperationalAt(new Date().toISOString());
        }
      }).catch(e=>{
        if(!ended&&!controller.signal.aborted) setSources(previous=>({...previous,[key]:{state:e.response?.status===403?"forbidden":"error"}}));
      }).finally(()=>{
        if(activeRequests.get(key)===controller)activeRequests.delete(key);
      });
    });
    const loadOperational=(changed=keys)=>{
      if(ended)return;
      const entries=keys.filter(key=>changed.includes(key)).map(key=>[key,operationalPaths[key]]);
      if(entries.length){lastOperational=Date.now();fetchPaths(entries);}
    };
    const batch=createChangeBatch(changed=>{if(!document.hidden&&navigator.onLine!==false)loadOperational(changed);});
    const attentionPaths = [
      ...(marketing ? [["proposals", "/commercial/proposals"],["opportunities","/opportunities"],["leads","/leads"]] : []),
      ...(finance ? [["finance", "/finance"]] : []),
      ...(support ? [["tickets", "/tickets"]] : []),
    ];
    const loadAll=()=>{loadOperational();fetchPaths([...attentionPaths,...(marketing?googlePaths:[])]);};
    const ref=changed=>changed?loadOperational(changed):loadAll();
    reloadRef.current=ref;

    setScopeLoaded(scopeKey);setSources({});setSecondary(false);setLastOperationalAt(null);status(keys.length?(navigator.onLine===false?"offline":"initial"):"none");
    loadOperational();
    fetchPaths(attentionPaths);
    const idle=setTimeout(()=>{if(!ended){setSecondary(true);if(marketing)fetchPaths(googlePaths);}},180);
    const wake=()=>{if(!document.hidden&&navigator.onLine!==false&&Date.now()-lastOperational>=1500)loadOperational();};
    const poll=setInterval(()=>{if(activeMode!=="live"||Date.now()-lastOperational>=120_000)wake();},fallbackInterval);
    const offline=()=>status(keys.length?"offline":"none");
    const online=()=>{if(keys.length&&activeMode==="offline")status("fallback");wake();};
    window.addEventListener("focus",wake);window.addEventListener("online",online);window.addEventListener("offline",offline);
    document.addEventListener("visibilitychange",wake);
    const connect=async()=>{
      if(!keys.length)return;
      try{
        const endpoint=dashboardRealtimeUrl(FUNCTIONS_BASE);
        if(!endpoint)throw new Error("Realtime indisponível");
        const [{data}, {RealtimeClient}]=await Promise.all([
          http.get("/dashboard?mode=realtime",{signal:init.signal}),
          import("@supabase/realtime-js"),
        ]);
        if(ended)return;
        if(data?.tenant_id!==scope||!data.publishable_key)throw new Error("Sessão fora da empresa ativa");
        const client=new RealtimeClient(endpoint,{params:{apikey:data.publishable_key},accessToken:async()=>tokenRef.current||null});
        await client.setAuth();
        if(ended){void client.disconnect();return;}
        stopRealtime=subscribeDashboardChanges(client,scope,keys,batch.queue,mode=>status(navigator.onLine===false?"offline":mode));
      }catch(_){if(!ended)status(navigator.onLine===false?"offline":"fallback");}
    };
    const connectTimer=setTimeout(connect,220);
    return()=>{
      ended=true;
      init.abort();
      activeRequests.forEach(controller=>controller.abort());
      stopRealtime?.();batch.cancel();
      clearInterval(poll);clearTimeout(idle);clearTimeout(connectTimer);
      if(reloadRef.current===ref)reloadRef.current=null;
      window.removeEventListener("focus",wake);window.removeEventListener("online",online);window.removeEventListener("offline",offline);
      document.removeEventListener("visibilitychange",wake);
    };
  },[scope,scopeKey,signedIn,clients,tasks,projects,marketing,finance,support]);
  const isCurrent=scopeLoaded===scopeKey&&signedIn;
  return {sources:isCurrent?sources:{},secondary:isCurrent&&secondary,lastOperationalAt:isCurrent?lastOperationalAt:null,liveMode:isCurrent?liveMode:"initial",allowed,taskCreate,marketing,reload,refreshOperational};
}
