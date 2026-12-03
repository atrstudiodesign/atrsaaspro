import { useCallback, useEffect, useRef, useState } from "react";
import { http } from "@/lib/api";

export function useOperations(user) {
  const scope = user?.tenant_id || user?.tenant?.id;
  const allowed = permission => Boolean(user?.is_super_admin || user?.effective_permissions?.[permission] === true);
  const clients = allowed("clients.read"), tasks = allowed("tasks.read"), projects = allowed("projects.read");
  const marketing = allowed("crm.read"), taskCreate = tasks && allowed("tasks.write");
  const [refresh, setRefresh] = useState(0);
  const [sources, setSources] = useState({});
  const [scopeLoaded,setScopeLoaded]=useState(null);
  const [secondary,setSecondary]=useState(false);
  const lastFocus=useRef(Date.now());
  const reload = useCallback(()=>setRefresh(x=>x+1), []);
  useEffect(()=>{
    const focus=()=>{if(!document.hidden && Date.now()-lastFocus.current>60_000){lastFocus.current=Date.now();reload();}};
    window.addEventListener("focus",focus);
    document.addEventListener("visibilitychange",focus);
    return()=>{window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus);};
  },[reload]);
  useEffect(()=>{
    if(!scope) return;
    const controller = new AbortController();
    const start = (entries) => entries.forEach(([key,path]) => {
      http.get(path,{signal:controller.signal}).then(({data})=>{
        if(!controller.signal.aborted) setSources(previous=>({...previous,[key]:{state:"ready",data}}));
      }).catch(e=>{
        if(!controller.signal.aborted) setSources(previous=>({...previous,[key]:{state:e.response?.status===403?"forbidden":"error"}}));
      });
    });
    setScopeLoaded(scope);
    setSources(previous=>refresh && scopeLoaded===scope?previous:{});
    setSecondary(false);
    start([...(clients?[["clients","/clients"]]:[]),...(tasks?[["tasks","/tasks"]]:[]),...(projects?[["projects","/projects"]]:[])]);
    const idle=setTimeout(()=>{
      if(controller.signal.aborted)return;
      setSecondary(true);
      if(marketing) start([["diagnostics","/google-insights?mode=diagnostics"],["history","/google-insights?mode=history"],["targets","/google-insights?mode=targets"],["business","/google-insights?mode=business-metrics"]]);
    },180);
    return()=>{controller.abort();clearTimeout(idle);};
    // scopeLoaded is a render guard, not a request dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[scope,refresh,clients,tasks,projects,marketing]);
  return {sources:scopeLoaded===scope?sources:{},secondary,allowed,taskCreate,marketing,reload};
}
