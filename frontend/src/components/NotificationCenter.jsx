import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bell, CheckSquare, FolderKanban, Target, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { brlFull, http } from "@/lib/api";
import { ActionDialog } from "@/features/google-actions/ActionDialog";

const sources = {
  tasks: ["/tasks","tasks.read"],
  finance: ["/finance","finance.read"],
  projects: ["/projects","projects.read"],
  opps: ["/opportunities","crm.read"],
};
const sourceOrder=Object.keys(sources);
const empty=Object.fromEntries(sourceOrder.map(key=>[key,[]]));

export default function NotificationCenter(){
  const {user}=useAuth(),scope=user?.tenant_id||user?.tenant?.id||null;
  const permissions=user?.effective_permissions;
  const available=sourceOrder.filter(key=>user?.is_super_admin||permissions?.[sources[key][1]]===true).join(",");
  const [open,setOpen]=useState(false),[refresh,setRefresh]=useState(0);
  const [cache,setCache]=useState({scope:null,available:"",data:empty,failed:0});
  const [loading,setLoading]=useState(true);
  const navigate=useNavigate();
  const baseline=useRef(null),lastRefresh=useRef(Date.now());
  const openNotifications=useCallback(()=>{setOpen(true);setRefresh(n=>n+1);},[]);
  useEffect(()=>{
    if(!scope||!available)return undefined;
    const refreshVisible=()=>{
      if(document.hidden||Date.now()-lastRefresh.current<90000)return;
      setRefresh(n=>n+1);
    };
    const interval=window.setInterval(refreshVisible,120000);
    document.addEventListener("visibilitychange",refreshVisible);
    window.addEventListener("focus",refreshVisible);
    return()=>{window.clearInterval(interval);document.removeEventListener("visibilitychange",refreshVisible);window.removeEventListener("focus",refreshVisible);};
  },[scope,available]);

  useEffect(()=>{
    if(!scope)return;
    const keys=available?available.split(","):[];
    const controller=new AbortController();
    lastRefresh.current=Date.now();
    setLoading(true);
    Promise.allSettled(keys.map(key=>http.get(sources[key][0],{signal:controller.signal}))).then(results=>{
      if(controller.signal.aborted)return;
      const data={...empty};
      results.forEach((item,index)=>{if(item.status==="fulfilled"&&Array.isArray(item.value.data))data[keys[index]]=item.value.data;});
      setCache({scope,available,data,failed:results.filter(r=>r.status==="rejected").length});
      setLoading(false);
    });
    return()=>controller.abort();
  },[available,scope,refresh]);

  const current=cache.scope===scope&&cache.available===available?cache:null;
  const alerts=useMemo(()=>{
    const data=current?.data||empty;
    const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
    const rows=[];
    const add=(source,level,items,predicate,describe)=>{
      items.filter(predicate).forEach((x,i)=>{rows.push({id:source+"-"+(x.id??i),level,...describe(x)});});
    };
    add("finance","P0",data.finance,x=>x.kind==="receber"&&x.status!=="pago"&&x.due_date&&x.due_date<today,
      x=>({title:x.client||x.description,detail:"Cobrança vencida · "+brlFull(x.amount),icon:Wallet,to:"/app/cobranca"}));
    add("projects","P0",data.projects,x=>x.status!=="concluido"&&x.end_date&&x.end_date<today,
      x=>({title:x.name,detail:"Projeto fora do prazo",icon:FolderKanban,to:"/app/projetos"}));
    add("tasks","P1",data.tasks,x=>x.status!=="done"&&x.due_date&&x.due_date<today,
      x=>({title:x.title,detail:"Tarefa vencida",icon:CheckSquare,to:"/app/tarefas"}));
    add("opps","P1",data.opps,x=>!["venda","perdido"].includes(x.stage)&&x.expected_close&&x.expected_close<today,
      x=>({title:x.title,detail:"Previsão comercial vencida",icon:Target,to:"/app/crm"}));
    return rows.slice(0,50);
  },[current]);

  useEffect(()=>{
    if(!current||loading||current.failed)return;
    const tag=scope+":"+available;
    const ids=new Set(alerts.map(x=>x.id));
    const previous=baseline.current;
    baseline.current={tag,ids};
    if(!previous||previous.tag!==tag||open)return;
    const added=[...ids].filter(id=>!previous.ids.has(id)).length;
    if(added>0)toast(added===1?"Novo alerta no ATR SaaS":`${added} novos alertas no ATR SaaS`,{
      duration:4500,id:"atr-notifications-updated",action:{label:"Ver",onClick:openNotifications}
    });
  },[alerts,available,current,loading,open,openNotifications,scope]);

  const close=()=>setOpen(false);
  const go=to=>{close();navigate(to);};
  return <>
    <button type="button" aria-label={alerts.length?`Notificações: ${alerts.length} alertas`:"Notificações"} aria-haspopup="dialog" aria-expanded={open}
      onClick={openNotifications} className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] text-[#A7B0AB] hover:border-primary/35 hover:text-primary">
      <Bell size={16} aria-hidden="true"/>
      {alerts.length>0&&<span aria-hidden="true" className="absolute -right-1 -top-1 min-w-4 rounded-full bg-destructive px-1 text-center text-[9px] font-bold text-white">{alerts.length}</span>}
    </button>
    {open&&<ActionDialog title="Centro de notificações" description="Pendências da empresa ativa." onDismiss={close}>
      <div className="atr-notification-content" aria-busy={loading}>
        {loading&&<p role="status" className="atr-notification-state">Atualizando notificações…</p>}
        {!loading&&current?.failed>0&&<p role="status" className="atr-notification-state">Algumas fontes não responderam. A lista pode estar incompleta.</p>}
        {!loading&&!available&&<p className="atr-notification-state">Não há fontes de alertas disponíveis para o seu perfil.</p>}
        {!loading&&Boolean(available)&&!alerts.length&&!current?.failed&&<p className="atr-notification-state"><AlertTriangle size={16} aria-hidden="true"/> Nenhuma pendência crítica.</p>}
        {alerts.length>0&&<ul aria-label="Alertas ativos">{alerts.map(({id,level,title,detail,to,icon:Icon})=><li key={id}>
          <button type="button" className="atr-notification-row" onClick={()=>go(to)}>
            <span className="atr-notification-level" data-level={level}>{level}</span><Icon size={16} aria-hidden="true"/>
            <span><b>{title||"Alerta"}</b><small>{detail}</small></span>
          </button>
        </li>)}</ul>}
      </div>
    </ActionDialog>}
  </>;
}
