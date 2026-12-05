import { useEffect, useId, useRef } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";
import { createPortal } from "react-dom";
import "./action-dialog.css";

export function ActionDialog({title, description, onDismiss, children, wide=false, busy=false, className="", animateExit=false}) {
  const ref=useRef(null),titleRef=useRef(null),id=useId();
  const exit=useRef(null);
  const dismiss=()=>{
    if(busy||exit.current)return;
    if(!animateExit||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      onDismiss();
      return;
    }
    ref.current.dataset.exiting="true";
    exit.current=window.setTimeout(onDismiss,160);
  };
  useEffect(()=>{
    const node=ref.current,trigger=document.activeElement;
    if(!node.open) node.showModal();
    titleRef.current?.focus();
    return()=>{
      if(exit.current)window.clearTimeout(exit.current);
      exit.current=null;
      if(node.open)node.close();
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus();
    };
  },[]);
  return createPortal(<dialog ref={ref} aria-labelledby={id} aria-describedby={description?id+"-summary":undefined} className={`atr-action-dialog ${wide?"atr-action-dialog-wide":""} ${className}`} onCancel={e=>{e.preventDefault();dismiss();}}>
    <header className="atr-action-header"><div><h2 tabIndex={-1} ref={titleRef} id={id}>{title}</h2>{description&&<p id={id+"-summary"}>{description}</p>}</div>
      <button type="button" aria-label="Fechar janela" onClick={dismiss} disabled={busy}><X size={18}/></button></header>
    <div className="atr-action-body">{children}</div>
  </dialog>,document.body);
}

export function ActionFeedback({action,onDismiss,children}) {
  const titles={discover:"Buscar propriedades Google",queue:"Processar fila de hoje",save:"Salvar propriedades",sync:"Sincronizar métricas"};
  const pending=action.phase==="pending",Icon=pending?LoaderCircle:action.phase==="error"||action.phase==="partial"?AlertCircle:CheckCircle2;
  return <ActionDialog title={titles[action.id]} onDismiss={onDismiss} busy={pending}>
    <div className="atr-action-feedback" data-phase={action.phase} role={action.phase==="error"?"alert":"status"}>
      <span className="atr-action-status-icon"><Icon aria-hidden="true" size={22}/></span><div><strong>{pending?"Em andamento":action.phase==="error"?"Não concluído":action.phase==="partial"?"Resultado parcial":"Concluído"}</strong><p>{action.message}</p></div>
    </div>
    {children}
    {!pending&&<footer><button type="button" className="atr-action-done" onClick={onDismiss}>{action.id==="discover"&&action.phase!=="error"?"Voltar à configuração":"Fechar"}</button></footer>}
  </ActionDialog>;
}
