import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Clock3, Play, Plus, RefreshCw, Search, Trash2, Workflow, Zap } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

import { canRunManually, dispatchStatus, filterAutomationRules, runLabels, summarizeAutomation } from "@/features/automation/model.mjs";

const TRIGGERS = [
  ["lead.created", "CRM", "Lead criado"], ["lead.updated", "CRM", "Lead atualizado"],
  ["opportunity.created", "CRM", "Oportunidade criada"], ["opportunity.stage_changed", "CRM", "Etapa da oportunidade alterada"], ["opportunity.converted", "CRM", "Oportunidade convertida em venda"],
  ["project.created", "Projetos", "Projeto criado"], ["project.status_changed", "Projetos", "Status do projeto alterado"], ["project.updated", "Projetos", "Projeto atualizado"],
  ["task.created", "Tarefas", "Tarefa criada"], ["task.status_changed", "Tarefas", "Status da tarefa alterado"], ["task.updated", "Tarefas", "Tarefa atualizada"],
  ["finance.created", "Financeiro", "Lançamento financeiro criado"], ["finance.status_changed", "Financeiro", "Status financeiro alterado"],
  ["product.created", "Estoque", "Produto criado"], ["stock.move_created", "Estoque", "Movimento de estoque registrado"], ["stock.applied", "Estoque", "Material aplicado em projeto"],
  ["purchase.created", "Compras", "Compra criada"], ["purchase.status_changed", "Compras", "Status da compra alterado"], ["purchase.received", "Compras", "Compra recebida"],
  ["rental.created", "Locação", "Locação criada"], ["rental.status_changed", "Locação", "Status da locação alterado"], ["rental.returned", "Locação", "Equipamento devolvido"],
  ["ticket.created", "Help Desk", "Chamado criado"], ["ticket.status_changed", "Help Desk", "Status do chamado alterado"], ["ticket.updated", "Help Desk", "Chamado atualizado"],
  ["whatsapp.conversation_started", "WhatsApp", "Nova conversa recebida"], ["whatsapp.message_received", "WhatsApp", "Mensagem recebida"], ["whatsapp.message_sent", "WhatsApp", "Mensagem enviada"],
];

const ACTIONS = [
  ["notify", "Notificar", "Cria uma notificação interna"],
  ["create_task", "Criar tarefa", "Abre uma tarefa no fluxo operacional"],
  ["create_project", "Criar projeto", "Cria um projeto automaticamente"],
  ["create_finance", "Criar financeiro", "Gera conta a receber ou pagar"],
  ["create_service_order", "Criar OS", "Gera uma ordem de serviço"],
  ["send_whatsapp", "Enviar WhatsApp", "Envia mensagem pelo número conectado do tenant"],
];
const OPERATORS = [["eq", "igual a"], ["neq", "diferente de"], ["contains", "contém"], ["gt", "maior que"], ["gte", "maior ou igual"], ["lt", "menor que"], ["lte", "menor ou igual"], ["exists", "está preenchido"]];
const MODES = [["automatic", "Automático"], ["manual", "Manual"], ["both", "Automático + manual"]];
const blankCondition = () => ({ field: "", operator: "eq", value: "" });
const blankAction = () => ({ type: "notify", params: { title: "Automação executada", body: "" } });
const blankForm = () => ({ name: "", module: "CRM", trigger_event: "lead.created", mode: "automatic", enabled: false, condition_mode: "all", conditions: [blankCondition()], actions: [blankAction()] });
const triggerInfo = (id) => TRIGGERS.find(([key]) => key === id) || [id, "Outro", id];
const actionInfo = (id) => ACTIONS.find(([key]) => key === id) || [id, id, ""];
const fmtDate = (value) => value ? new Date(value).toLocaleString("pt-BR") : "—";

function ActionParams({ action, onChange }) {
  const p = action.params || {};
  const set = (key) => (event) => onChange({ ...action, params: { ...p, [key]: event.target.value } });
  if (action.type === "notify") return <><Field label="Título"><input value={p.title || ""} onChange={set("title")} className={inputCls} /></Field><Field label="Mensagem"><input value={p.body || ""} onChange={set("body")} placeholder="Use {{campo}} para dados do evento" className={inputCls} /></Field></>;
  if (action.type === "create_task") return <><Field label="Título"><input value={p.title || ""} onChange={set("title")} placeholder="Ex.: Retornar {{client_name}}" className={inputCls} /></Field><Field label="Responsável"><input value={p.assignee || ""} onChange={set("assignee")} className={inputCls} /></Field><Field label="Prioridade"><select value={p.priority || "media"} onChange={set("priority")} className={inputCls}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></Field><Field label="Prazo em dias"><input type="number" min="0" value={p.due_days || ""} onChange={set("due_days")} className={inputCls} /></Field><Field label="Descrição" span><textarea rows="2" value={p.description || ""} onChange={set("description")} className={inputCls} /></Field></>;
  if (action.type === "create_project") return <><Field label="Nome do projeto"><input value={p.name || ""} onChange={set("name")} placeholder="{{title}}" className={inputCls} /></Field><Field label="Etapa"><select value={p.status || "planejamento"} onChange={set("status")} className={inputCls}><option value="planejamento">Planejamento</option><option value="execucao">Execução</option><option value="vistoria">Vistoria</option><option value="concluido">Concluído</option></select></Field></>;
  if (action.type === "create_finance") return <><Field label="Descrição"><input value={p.description || ""} onChange={set("description")} placeholder="Cobrança {{client_name}}" className={inputCls} /></Field><Field label="Tipo"><select value={p.kind || "receber"} onChange={set("kind")} className={inputCls}><option value="receber">A receber</option><option value="pagar">A pagar</option></select></Field><Field label="Campo do valor"><input value={p.amount_field || ""} onChange={set("amount_field")} placeholder="amount ou total" className={inputCls} /></Field><Field label="Prazo em dias"><input type="number" min="0" value={p.due_days || "7"} onChange={set("due_days")} className={inputCls} /></Field><Field label="Categoria" span><input value={p.category || "Automação"} onChange={set("category")} className={inputCls} /></Field></>;
  if (action.type === "create_service_order") return <><Field label="Título"><input value={p.title || ""} onChange={set("title")} placeholder="OS - {{client_name}}" className={inputCls} /></Field><Field label="Técnico"><input value={p.technician || ""} onChange={set("technician")} className={inputCls} /></Field><Field label="Observações" span><textarea rows="2" value={p.notes || ""} onChange={set("notes")} className={inputCls} /></Field></>;
  if (action.type === "send_whatsapp") return <><Field label="Destinatário"><input value={p.to || "{{client_whatsapp}}"} onChange={set("to")} placeholder="{{client_whatsapp}}" className={inputCls} /></Field><Field label="Mensagem" span><textarea rows="3" value={p.body || ""} onChange={set("body")} placeholder="Olá {{client_name}}, sua solicitação foi recebida." className={inputCls} /></Field></>;
  return null;
}

export default function Automacao() {
  const { user } = useAuth();
  const [rules, setRules] = useState([]);
  const [runs, setRuns] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blankForm());
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState("");
  const [editingId, setEditingId] = useState(null);

  const [sources,setSources]=useState(null),[filter,setFilter]=useState({search:"",module:"",state:""}),[runFilter,setRunFilter]=useState("");
  const revision=useRef({load:0,dispatch:false});
  const canWrite=Boolean(user?.is_super_admin||user?.effective_permissions?.["automation.write"]===true);
  const load = async () => {
    const stamp=++revision.current.load;
    setSources(null);
    const results=await Promise.allSettled([http.get("/workflow_rules"),http.get("/workflow_runs")]);
    if(stamp!==revision.current.load)return;
    const states=results.map(result=>result.status==="fulfilled"&&Array.isArray(result.value.data)?"ready":result.reason?.response?.status===403?"restricted":"error");
    setRules(states[0]==="ready"?results[0].value.data:[]);
    setRuns(states[1]==="ready"?results[1].value.data:[]);
    setSources({rules:states[0],runs:states[1]});
  };
  useEffect(()=>{const guard=revision.current;load();return()=>{guard.load++;};},[]);
  const stats=useMemo(()=>summarizeAutomation(rules,runs),[rules,runs]);
  const selectedRules=useMemo(()=>filterAutomationRules(rules,filter),[rules,filter]);
  const selectedRuns=useMemo(()=>runs.filter(run=>!runFilter||run.status===runFilter),[runs,runFilter]);
  const modules=[...new Set(rules.map(rule=>rule.module).filter(Boolean))].sort();
  const names=useMemo(()=>new Map(rules.map(rule=>[rule.id,rule.name])),[rules]);
  const stateText=state=>!state?"Carregando…":state==="restricted"?"Sem acesso a esta fonte.":"Não foi possível confirmar esta fonte.";
  const setField=(key,value)=>setFilter(previous=>({...previous,[key]:value}));

  const setTrigger = (event) => {
    const value = event.target.value; const info = triggerInfo(value);
    setForm((state) => ({ ...state, trigger_event: value, module: info[1] }));
  };
  const patchCondition = (index, key, value) => setForm((state) => ({ ...state, conditions: state.conditions.map((item, i) => i === index ? { ...item, [key]: value } : item) }));
  const patchAction = (index, value) => setForm((state) => ({ ...state, actions: state.actions.map((item, i) => i === index ? value : item) }));
  const changeActionType = (index, type) => patchAction(index, { type, params: type === "send_whatsapp" ? { to: "{{client_whatsapp}}", body: "" } : type === "create_finance" ? { kind: "receber", due_days: "7", category: "Automação" } : {} });

  const openCreate = () => { setEditingId(null); setForm(blankForm()); setOpen(true); };
  const openEdit = (rule) => { const mode=Array.isArray(rule.conditions?.all)?"all":Array.isArray(rule.conditions?.any)?"any":"all"; const conditions=rule.conditions?.[mode]||[]; setEditingId(rule.id); setForm({name:rule.name||"",module:rule.module||triggerInfo(rule.trigger_event)[1],trigger_event:rule.trigger_event||"lead.created",mode:rule.mode||"automatic",enabled:rule.enabled!==false,condition_mode:mode,conditions:conditions.length?conditions.map(x=>({...blankCondition(),...x})):[blankCondition()],actions:Array.isArray(rule.actions)&&rule.actions.length?rule.actions.map(x=>({type:x.type,params:x.params||{}})):[blankAction()]}); setOpen(true); };

  const saveRule = async (event) => {
    event.preventDefault();
    if (!canWrite||saving)return;
    if (!form.name.trim()) return toast.error("Informe o nome da automação.");
    if (!form.actions.length) return toast.error("Adicione pelo menos uma ação.");
    const usableConditions = form.conditions.filter((item) => item.field.trim()).map((item) => ({ field: item.field.trim(), operator: item.operator, ...(item.operator === "exists" ? {} : { value: item.value }) }));
    setSaving(true);
    try {
      const payload={name: form.name.trim(), module: form.module, trigger_event: form.trigger_event, mode: form.mode, enabled: form.enabled, conditions: usableConditions.length ? { [form.condition_mode]: usableConditions } : {}, actions: form.actions.map((item) => ({ type: item.type, params: item.params || {} }))};
      if(editingId) await http.put(`/workflow_rules/${editingId}`,payload); else await http.post("/workflow_rules",payload);
      setOpen(false); setEditingId(null); setForm(blankForm()); await load(); toast.success(editingId?"Automação atualizada":form.enabled?"Automação ativa criada":"Automação criada como pausada");
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível criar a automação.")); }
    finally { setSaving(false); }
  };

  const toggle = async (rule) => {
    if(!canWrite)return;
    try { await http.put(`/workflow_rules/${rule.id}`, { enabled: !rule.enabled }); setRules((list) => list.map((item) => item.id === rule.id ? { ...item, enabled: !item.enabled } : item)); }
    catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível alterar a regra.")); }
  };
  const remove = async (id) => {
    if(!canWrite||!window.confirm("Excluir esta automação? Esta ação não apaga registros já gerados."))return;
    try { await http.delete(`/workflow_rules/${id}`); setRules((list) => list.filter((item) => item.id !== id)); toast.success("Automação removida"); }
    catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível remover a automação.")); }
  };
  const runManual = async rule => {
    if(!canWrite||!canRunManually(rule)||revision.current.dispatch)return;
    if(!window.confirm("Executar "+rule.name+"? As ações configuradas podem criar registros ou enviar mensagens."))return;
    revision.current.dispatch=true;setRunning(rule.id);
    try{
      const {data}=await http.post("/workflow/dispatch",{rule_id:rule.id,event:"manual",input:{source:"manual",requested_at:new Date().toISOString()}});
      const result=dispatchStatus(data,rule.id);
      if(result.status==="success")toast.success("Execução registrada com sucesso.");
      else if(result.status==="failed")toast.error(result.error||"A automação registrou uma falha.");
      else if(result.status==="skipped")toast.info("A regra não foi executada porque as condições não foram atendidas.");
      else toast.warning("O servidor não confirmou a execução. Confira o histórico antes de tentar de novo.");
      await load();
    }catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível confirmar a execução. Confira o histórico antes de tentar de novo."));}
    finally{revision.current.dispatch=false;setRunning("");}
  };

  return <div className="rise min-w-0 space-y-6" data-testid="automacao-page">
    <PageHeader title="Automação" subtitle="Gerencie as regras da empresa ativa e acompanhe o resultado das execuções." action={<div className="flex flex-wrap gap-2"><button type="button" onClick={load} disabled={!sources||!!running} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw size={14}/> Atualizar</button>{canWrite&&<button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" data-testid="new-workflow-button"><Plus size={15}/> Nova automação</button>}</div>} />
    <ModuleOverview title="Central de automações" description="Contagens das regras e do histórico retornado para a empresa ativa." actionLabel="Ver regras" loading={!sources}
      cards={[["Regras cadastradas",sources?.rules==="ready"?rules.length:null],["Regras ativas",sources?.rules==="ready"?stats.active:null,sources?.rules==="ready"?stats.automatic+" com disparo automático":null],["Execuções com sucesso",sources?.runs==="ready"?stats.groups.success:null],["Execuções com falha",sources?.runs==="ready"?stats.groups.failed:null]]}>
      <section className="atr-ops-box min-w-0" aria-label="Resultado das execuções"><h3 className="text-sm font-semibold">Resultado das execuções</h3>
       {sources?.runs!=="ready"?<p className="mt-2 text-sm text-muted-foreground">{stateText(sources?.runs)}</p>:!runs.length?<p className="mt-2 text-sm text-muted-foreground">Nenhuma execução registrada.</p>:<ul className="mt-3 grid gap-2 md:grid-cols-2" data-testid="workflow-run-distribution">{Object.entries(stats.groups).filter(([key,count])=>key!=="other"||count>0).map(([key,count])=><li key={key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(32px,1fr)_auto] items-center gap-2 text-xs"><span>{runLabels[key]||"Outros resultados"}</span><span aria-hidden="true" className="h-1.5 rounded-full bg-muted"><span className={"block h-full rounded-full "+(key==="failed"?"bg-destructive":"bg-primary")} style={{width:count/runs.length*100+"%"}}/></span><strong>{count}</strong></li>)}</ul>}
      </section>
    </ModuleOverview>
    {(sources?.rules==="error"||sources?.runs==="error")&&<p role="alert" className="rounded-xl border border-amber-500/30 p-3 text-sm">Não foi possível confirmar {sources.rules==="error"&&sources.runs==="error"?"as regras e as execuções":sources.rules==="error"?"as regras":"o histórico de execuções"}. <button type="button" onClick={load} className="text-primary underline">Tentar novamente</button></p>}

    <div id="module-details" tabIndex={-1} className="atr-ops atr-module-details-anchor grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,.7fr)]">
      <section className="min-w-0 space-y-3">
        <header><h2 className="text-lg font-bold">Regras</h2><p className="text-xs text-muted-foreground">{sources?.rules==="ready"?selectedRules.length+" de "+rules.length+" na seleção":"Automações da empresa"}</p></header>
        <div className="grid min-w-0 gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-3">
         <label className="relative min-w-0 text-xs text-muted-foreground">Buscar regra<Search size={14} className="pointer-events-none absolute bottom-3 left-3"/><input value={filter.search} onChange={e=>setField("search",e.target.value)} className={inputCls+" mt-1 min-w-0 pl-9"} placeholder="Nome ou evento"/></label>
         <label className="min-w-0 text-xs text-muted-foreground">Módulo<select value={filter.module} onChange={e=>setField("module",e.target.value)} className={inputCls+" mt-1 min-w-0"}><option value="">Todos</option>{modules.map(module=><option key={module}>{module}</option>)}</select></label>
         <label className="min-w-0 text-xs text-muted-foreground">Estado da regra<select value={filter.state} onChange={e=>setField("state",e.target.value)} className={inputCls+" mt-1 min-w-0"}><option value="">Todas</option><option value="active">Ativas</option><option value="paused">Pausadas</option></select></label>
        </div>
        {sources?.rules!=="ready"?<p className="atr-ops-box text-sm">{stateText(sources?.rules)}</p>:!selectedRules.length?<div className="atr-ops-box text-center"><Workflow size={19} className="mx-auto mb-2 text-primary"/><p className="text-sm">{rules.length?"Nenhuma regra corresponde aos filtros.":"Nenhuma regra configurada."}</p></div>:<div className="grid gap-3 2xl:grid-cols-2">{selectedRules.map(rule=>{
         const [,module,label]=triggerInfo(rule.trigger_event),mode=MODES.find(([key])=>key===rule.mode)?.[1]||"Modo não informado";
         const actions=Array.isArray(rule.actions)?rule.actions:[];
         return <article key={rule.id} className="atr-ops-box flex min-w-0 flex-col break-words" data-testid={"workflow-rule-"+rule.id}>
          <div className="flex flex-wrap items-center gap-2"><span className={"rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold "+(rule.enabled?"text-primary":"text-muted-foreground")}>{rule.enabled?"Ativa":"Pausada"}</span><span className="text-xs text-muted-foreground">{mode}</span></div>
          <h3 className="mt-2 text-sm font-bold">{rule.name}</h3><p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">{module}<ArrowRight size={12} aria-hidden="true"/>{label}</p>
          <ul className="mb-3 mt-2 flex flex-wrap gap-1" aria-label="Ações configuradas">{actions.map((action,index)=><li key={index} className="rounded-md border border-border px-2 py-1 text-[10px]">{actionInfo(action.type)[1]}</li>)}</ul>
          <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
           {canWrite&&canRunManually(rule)&&<button type="button" onClick={()=>runManual(rule)} disabled={!!running} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-primary/30 px-3 text-xs font-semibold text-primary disabled:opacity-50" data-testid={"workflow-run-"+rule.id}><Play size={13}/>{running===rule.id?"Executando…":"Executar"}</button>}
           <RecordActions testIdPrefix={"workflow-"+rule.id} title={rule.name} text={module+" · "+label+" · "+mode} onEdit={canWrite?()=>openEdit(rule):null} onSuspend={canWrite&&rule.enabled?()=>toggle(rule):null} onResume={canWrite&&!rule.enabled?()=>toggle(rule):null} suspended={!rule.enabled} onDelete={canWrite?()=>remove(rule.id):null} document={{type:"AUTOMAÇÃO",number:String(rule.id).slice(0,8).toUpperCase(),title:rule.name,subtitle:module+" · "+label,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Módulo",value:module},{label:"Disparo",value:label},{label:"Modo",value:mode},{label:"Situação",value:rule.enabled?"Ativa":"Pausada"}],sections:[{title:"Condições",content:JSON.stringify(rule.conditions||{},null,2)},{title:"Ações",content:JSON.stringify(actions,null,2)}],responsible:user?.name||"Responsável"}}/>
          </footer>
         </article>;
        })}</div>}
      </section>
      <section className="atr-ops-box min-w-0"><header className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><h2 className="font-bold">Últimas execuções</h2><p className="text-xs text-muted-foreground">Até 20 por filtro do histórico disponível.</p></div><label className="text-xs text-muted-foreground">Resultado<select value={runFilter} onChange={event=>setRunFilter(event.target.value)} className={inputCls+" mt-1"}><option value="">Todos</option>{Object.entries(runLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></header>
       {sources?.runs!=="ready"?<p className="text-sm">{stateText(sources?.runs)}</p>:!selectedRuns.length?<p className="flex items-center gap-2 text-sm text-muted-foreground"><Clock3 size={14}/>{runs.length?"Nenhuma execução neste filtro.":"Nenhuma execução registrada."}</p>:<div className="max-h-[38rem] divide-y divide-border overflow-y-auto">{selectedRuns.slice(0,20).map(run=><article key={run.id} className="py-3" data-testid={"workflow-run-history-"+run.id}><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words text-sm font-semibold">{names.get(run.rule_id)||"Regra do histórico"}</h3><p className="text-xs text-muted-foreground">{run.entity_type||run.input?.event||"Origem não informada"} · {fmtDate(run.created_at)}</p></div><span className={"rounded-md border border-border px-2 py-1 text-[10px] font-semibold "+(run.status==="failed"?"text-destructive":"text-muted-foreground")}>{Object.hasOwn(runLabels,run.status)?runLabels[run.status]:"Resultado não reconhecido"}</span></div>{run.error&&<p className="mt-2 break-words rounded-md bg-destructive/5 p-2 text-xs text-destructive">{run.error}</p>}</article>)}</div>}
      </section>
    </div>

    <Modal open={open&&canWrite} hideFooter onClose={() => {if(!saving){setOpen(false);setEditingId(null)}}} title={editingId?"Alterar automação":"Nova automação"} onSubmit={saveRule} testId="workflow-modal">
      <Field label="Nome" span><input required value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} className={inputCls} data-testid="workflow-name" /></Field>
      <Field label="Modo"><select value={form.mode} onChange={(e) => setForm((s) => ({ ...s, mode: e.target.value }))} className={inputCls} data-testid="workflow-mode">{MODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      <Field label="Quando"><select value={form.trigger_event} onChange={setTrigger} className={inputCls} data-testid="workflow-trigger">{TRIGGERS.map(([id, module, label]) => <option key={id} value={id}>{module} · {label}</option>)}</select></Field>

      <label className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-sm"><input type="checkbox" checked={form.enabled} onChange={event=>setForm(current=>({...current,enabled:event.target.checked}))} className="mt-1 accent-primary"/><span><strong>Deixar regra ativa</strong><small className="block text-xs text-muted-foreground">Desmarque para revisar a configuração antes de ativar o disparo.</small></span></label>
      <div className="sm:col-span-2 mt-2 border-t border-border pt-4"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Condições</p><p className="mt-0.5 text-[11px] text-muted-foreground">Campos usam o payload do evento, por exemplo: status, amount, client_name, body.</p></div><select value={form.condition_mode} onChange={(e) => setForm((s) => ({ ...s, condition_mode: e.target.value }))} className="h-8 rounded-md border border-input bg-background px-2 text-xs"><option value="all">Todas</option><option value="any">Qualquer uma</option></select></div>
        <div className="mt-3 space-y-2">{form.conditions.map((condition, index) => <div key={index} className="grid gap-2 rounded-lg border border-border bg-background p-3 md:grid-cols-[1fr_150px_1fr_34px]"><input value={condition.field} onChange={(e) => patchCondition(index, "field", e.target.value)} placeholder="Campo: status" className={inputCls} data-testid={`workflow-condition-field-${index}`} /><select value={condition.operator} onChange={(e) => patchCondition(index, "operator", e.target.value)} className={inputCls}>{OPERATORS.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select><input disabled={condition.operator === "exists"} value={condition.value} onChange={(e) => patchCondition(index, "value", e.target.value)} placeholder="Valor" className={inputCls} /><button type="button" onClick={() => setForm((s) => ({ ...s, conditions: s.conditions.filter((_, i) => i !== index) }))} className="flex h-10 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></div>)}</div><button type="button" onClick={() => setForm((s) => ({ ...s, conditions: [...s.conditions, blankCondition()] }))} className="mt-2 text-xs font-semibold text-primary">+ condição</button>
      </div>

      <div className="sm:col-span-2 mt-2 border-t border-border pt-4"><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Ações</p><div className="mt-3 space-y-3">{form.actions.map((action, index) => <div key={index} className="rounded-lg border border-border bg-background p-3"><div className="flex items-center gap-2"><select value={action.type} onChange={(e) => changeActionType(index, e.target.value)} className={`${inputCls} flex-1`} data-testid={`workflow-action-type-${index}`}>{ACTIONS.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select><button type="button" onClick={() => setForm((s) => ({ ...s, actions: s.actions.filter((_, i) => i !== index) }))} className="flex h-10 w-10 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></div><p className="mt-1 text-[10px] text-muted-foreground">{actionInfo(action.type)[2]}</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><ActionParams action={action} onChange={(value) => patchAction(index, value)} /></div></div>)}</div><button type="button" onClick={() => setForm((s) => ({ ...s, actions: [...s.actions, blankAction()] }))} className="mt-2 text-xs font-semibold text-primary">+ ação</button></div>
      <div className="sm:col-span-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-[11px] text-muted-foreground"><strong className="text-foreground">Templates:</strong> use valores do evento como <code>{"{{client_name}}"}</code>, <code>{"{{amount}}"}</code>, <code>{"{{project_id}}"}</code> e <code>{"{{body}}"}</code>.</div>
      <button type="submit" disabled={saving} className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="workflow-save"><Zap size={14} />{saving ? "Salvando..." : "Salvar automação"}</button>
    </Modal>
  </div>;
}
