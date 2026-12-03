const priority = { urgente: 0, alta: 1, media: 2, baixa: 3 };
export const normalizeWorkText = value => String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const due = raw => /^\d{4}-\d{2}-\d{2}$/.test(String(raw||"").slice(0,10)) ? String(raw).slice(0,10) : "";
export const localDay = (now=new Date()) => [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
export const isTaskLate = (task,today) => task.status!=="done" && Boolean(due(task.due_date)) && due(task.due_date)<today;
export function filterTasks(items,projects,{query="",urgency="all",today=localDay()}={}) {
  const linked=new Map(projects.map(p=>[p.id,p.name]));
  const term=normalizeWorkText(query);
  return items.filter(t=>{
    if(urgency==="late"&&!isTaskLate(t,today))return false;
    if(urgency==="high"&&!(t.priority==="alta"||t.priority==="urgente"))return false;
    const search=normalizeWorkText([t.title,t.assignee,linked.get(t.project_id),...Object.values(t.niche_data||{})].join(" "));
    return !term||search.includes(term);
  }).sort((a,b)=>(a.status==="done"&&b.status==="done"?
    String(b.updated_at||b.created_at||"").localeCompare(String(a.updated_at||a.created_at||"")):
    Number(isTaskLate(b,today))-Number(isTaskLate(a,today))||(priority[a.priority]??4)-(priority[b.priority]??4)||
    (due(a.due_date)||"9999").localeCompare(due(b.due_date)||"9999")) || String(a.title||"").localeCompare(String(b.title||""),"pt-BR"));
}
export function projectPortfolio(items,{query="",stage="all",sort="due"}={}) {
  const term=normalizeWorkText(query);
  return items.filter(p=>(stage==="all"||p.status===stage)&&(!term||
    normalizeWorkText([p.name,p.client,p.status,...Object.values(p.niche_data||{})].join(" ")).includes(term)))
    .sort((a,b)=>(sort==="name"?0:Number(a.status==="concluido")-Number(b.status==="concluido")||
      (due(a.end_date)||"9999").localeCompare(due(b.end_date)||"9999"))||String(a.name||"").localeCompare(String(b.name||""),"pt-BR"));
}
