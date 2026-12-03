export const portalStages = [
  {id:"todo",label:"A fazer",color:"bg-secondary text-foreground"},
  {id:"doing",label:"Em produção",color:"bg-primary/10 text-primary"},
  {id:"review",label:"Em revisão",color:"bg-amber-500/10 text-amber-700 dark:text-amber-300"},
  {id:"done",label:"Concluída",color:"bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"},
  {id:"unknown",label:"Sem etapa definida",color:"bg-secondary text-foreground"},
];
const stageIds=new Set(portalStages.slice(0,-1).map(stage=>stage.id));
export const portalStage = value => stageIds.has(value)?value:"unknown";
export function productionView(tasks, project, stage) {
  const scoped=project==="all"?tasks:tasks.filter(task=>task.project_id===project);
  const counts=Object.fromEntries(portalStages.map(({id})=>[id,0]));
  for(const task of scoped) counts[portalStage(task.status)]++;
  return {
    counts,total:scoped.length,
    percent:scoped.length?Math.round(counts.done/scoped.length*100):null,
    visible:stage==="all"?scoped:scoped.filter(task=>portalStage(task.status)===stage),
  };
}

export function displayDeadline(value) {
  const iso=typeof value==="string"?value.slice(0,10):"";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return "Sem prazo";
  const date=new Date(iso+"T12:00:00Z");
  if(Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==iso)return "Sem prazo";
  return date.toLocaleDateString("pt-BR",{timeZone:"UTC"});
}
